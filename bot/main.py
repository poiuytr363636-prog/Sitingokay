"""Project Monterey key bot.

Buttons on the key panel (posted by an admin with /panel):
  Get Key      issue a Soteria Oracle key valid for 24 hours, or return the live one
  Key Status   show how long your current key is still valid, without revealing it

The chat panel (posted with /chatpanel) is separate and has its own button:
  Chat Key     issue a 7 day key for the Roblox chat to members with the subscriber role

Admin slash commands (Discord user IDs listed in ADMIN_IDS):
  /panel       post the key panel with buttons in the current channel
  /keyinfo     show a user's key expiry (never the key itself)
  /resetuser   forget a user's stored key so they can get a new one
  /chatpanel   post the chat key panel in the current channel
  /chatreset   remove a user's chat key and unlink their Roblox account

Chat keys need BOT_SECRET (the same value as on the site). CHAT_SITE_URL and CHAT_ROLE_ID are optional.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

import aiohttp
import discord
from discord import app_commands

log = logging.getLogger("project_monterey_bot")

SOTERIA_GENERATE_URL = "https://soteria.rip/api/oracle/keys/generate"
# Observed on a real Soteria response: 32 hex characters. The Soteria docs say 64, so both lengths
# are accepted. Any other shape is rejected and logged.
KEY_RE = re.compile(r"(?:[0-9a-fA-F]{32}|[0-9a-fA-F]{64})")

SOTERIA_STATUS_MESSAGES = {
    400: "Soteria rejected the request data",
    401: "Soteria rejected the API key (SOTERIA_API_KEY); create a new one in your Soteria settings",
    403: "the Soteria account has no active Oracle membership, or it is banned",
    404: "Soteria service not found; check SOTERIA_SERVICE_ID",
    429: "Soteria rate limit reached; try again in a minute",
}

PANEL_TITLE = "Project Monterey: Get Your Key"
PANEL_TEXT = (
    "**1.** Press **Get Key**. The bot sends your key in a message only you can see.\n"
    "**2.** The key is valid for **24 hours**. Pressing **Get Key** again while it is valid returns the same key.\n"
    "**3.** Paste the key into the script.\n\n"
    "Press **Key Status** to see how much time is left."
)
chat_panel_title = "Project Monterey: Chat Key"
chat_panel_text = (
    "**1.** You need the subscriber role on this server.\n"
    "**2.** Press **Chat Key**. Only you can see the reply.\n"
    "**3.** Paste the key into the chat window in Roblox. It works for **7 days** and for one Roblox account."
)
MSG_ADMIN_ONLY = "This command is for administrators only."
MSG_NO_PANEL_CHANNEL = "The panel cannot be posted in this channel."
MSG_PANEL_POSTED = "Panel posted."
MSG_NO_ACTIVE_KEY = "You have no active key. Press **Get Key** to receive one."
MSG_SOTERIA_UNREACHABLE = "Could not reach Soteria. Try again in a minute."


class KeyServiceError(Exception):
    """Soteria refused the request or returned something unusable."""


class ChatKeyError(Exception):
    """The chat site refused the request or could not be reached."""


@dataclass(frozen=True)
class Config:
    discord_token: str
    soteria_api_key: str
    service_id: str
    guild_id: int | None
    key_lifetime: timedelta
    max_hwids: int
    data_file: Path
    admin_ids: frozenset[int]
    webhook_url: str | None
    bot_secret: str | None
    chat_site_url: str
    chat_role_id: int


def load_env_file(path: Path, environ: dict[str, str]) -> int:
    """Load KEY=VALUE lines from a .env file into environ. Existing variables win.

    Returns the number of variables set. A missing file is not an error.
    """
    if not path.is_file():
        return 0
    loaded = 0
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        name = name.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if name and name not in environ:
            environ[name] = value
            loaded += 1
    return loaded


def parse_admin_ids(raw: str) -> frozenset[int]:
    """Parse ADMIN_IDS such as '123456789012345678, 987654321098765432'."""
    ids: set[int] = set()
    for part in re.split(r"[,\s]+", raw.strip()):
        if not part:
            continue
        if not part.isdigit():
            raise SystemExit(f"ADMIN_IDS contains a value that is not a Discord ID: {part!r}")
        ids.add(int(part))
    return frozenset(ids)


def parse_webhook_url(raw: str) -> str | None:
    """Optional Discord webhook that receives a log entry for every issued key."""
    value = raw.strip()
    if not value:
        return None
    if not re.match(r"^https://(?:discord|discordapp)\.com/api/webhooks/\d+/[\w-]+$", value):
        raise SystemExit("DISCORD_WEBHOOK_URL must be a Discord webhook URL (https://discord.com/api/webhooks/...)")
    return value


def parse_bot_secret(raw: str) -> str | None:
    """Optional secret shared with the chat site. Chat keys stay disabled without it."""
    value = raw.strip()
    if not value:
        return None
    if len(value) < 32:
        raise SystemExit("BOT_SECRET must be at least 32 characters long")
    return value


def load_config(env: dict[str, str]) -> Config:
    def required(name: str) -> str:
        value = env.get(name, "").strip()
        if not value:
            raise SystemExit(f"Missing required setting {name} (set it in the environment or .env)")
        return value

    def positive_int(name: str, default: str) -> int:
        raw = env.get(name, default).strip()
        try:
            value = int(raw)
        except ValueError:
            raise SystemExit(f"{name} must be an integer, got {raw!r}") from None
        if value <= 0:
            raise SystemExit(f"{name} must be greater than zero, got {value}")
        return value

    guild_raw = env.get("GUILD_ID", "").strip()
    try:
        guild_id = int(guild_raw) if guild_raw else None
    except ValueError:
        raise SystemExit(f"GUILD_ID must be a numeric Discord server ID, got {guild_raw!r}") from None

    max_hwids = positive_int("MAX_HWIDS", "1")
    if max_hwids > 10:
        raise SystemExit("MAX_HWIDS must be between 1 and 10 (Soteria limit)")

    return Config(
        discord_token=required("DISCORD_TOKEN"),
        soteria_api_key=required("SOTERIA_API_KEY"),
        service_id=required("SOTERIA_SERVICE_ID"),
        guild_id=guild_id,
        key_lifetime=timedelta(hours=positive_int("KEY_LIFETIME_HOURS", "24")),
        max_hwids=max_hwids,
        data_file=Path(env.get("DATA_FILE", "data/keys.json")),
        admin_ids=parse_admin_ids(env.get("ADMIN_IDS", "")),
        webhook_url=parse_webhook_url(env.get("DISCORD_WEBHOOK_URL", "")),
        bot_secret=parse_bot_secret(env.get("BOT_SECRET", "")),
        chat_site_url=env.get("CHAT_SITE_URL", "").strip().rstrip("/") or "https://project-monterey.vercel.app",
        chat_role_id=positive_int("CHAT_ROLE_ID", "1564373212790399036"),
    )


def format_expiry(moment: datetime) -> str:
    """ISO 8601 UTC timestamp in the form Soteria expects."""
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_record_expiry(record: object) -> datetime | None:
    """Return the expiry of a stored record, or None if the record is malformed."""
    if not isinstance(record, dict):
        return None
    key = record.get("key")
    raw = record.get("expires_at")
    if not isinstance(key, str) or not isinstance(raw, str):
        return None
    try:
        expires = datetime.fromisoformat(raw)
    except ValueError:
        return None
    if expires.tzinfo is None:
        return None
    return expires


def human_remaining(delta: timedelta) -> str:
    total_minutes = max(0, int(delta.total_seconds() // 60))
    hours, minutes = divmod(total_minutes, 60)
    if hours:
        return f"{hours} h {minutes} min"
    return f"{minutes} min"


class KeyStore:
    """Per-user key records in a JSON file. Writes are atomic (temp file + replace)."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.lock = asyncio.Lock()
        self._records: dict[str, dict] = self._load()

    def _load(self) -> dict[str, dict]:
        if not self.path.exists():
            return {}
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            # Refuse to start rather than silently forget issued keys.
            raise SystemExit(f"Cannot read key store {self.path}: {exc}") from exc
        if not isinstance(data, dict):
            raise SystemExit(f"Key store {self.path} must contain a JSON object")
        return data

    def active(self, user_id: str, now: datetime) -> tuple[str, datetime] | None:
        record = self._records.get(user_id)
        expires = parse_record_expiry(record)
        if expires is None or expires <= now:
            return None
        return record["key"], expires

    def _write(self, records: dict[str, dict]) -> None:
        self._records = records
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(self.path.suffix + ".tmp")
        tmp.write_text(json.dumps(self._records, indent=2), encoding="utf-8")
        os.replace(tmp, self.path)

    def _pruned(self, now: datetime) -> dict[str, dict]:
        kept: dict[str, dict] = {}
        for uid, record in self._records.items():
            expiry = parse_record_expiry(record)
            if expiry is not None and expiry > now:
                kept[uid] = record
        return kept

    def save(self, user_id: str, key: str, expires: datetime, now: datetime) -> None:
        """Store a key and drop records that already expired. Call with self.lock held."""
        kept = self._pruned(now)
        kept[user_id] = {"key": key, "expires_at": expires.isoformat()}
        self._write(kept)

    def remove(self, user_id: str, now: datetime) -> bool:
        """Forget a user's record. Returns True if one was removed. Call with self.lock held."""
        kept = self._pruned(now)
        existed = user_id in kept or user_id in self._records
        kept.pop(user_id, None)
        self._write(kept)
        return existed


async def generate_key(
    session: aiohttp.ClientSession,
    cfg: Config,
    user_id: str,
    expires: datetime,
    url: str = SOTERIA_GENERATE_URL,
    label: str | None = None,
) -> str:
    body = {
        "serviceId": cfg.service_id,
        "name": label or f"dc-{user_id}",
        "expiresAt": format_expiry(expires),
        "maxHwids": cfg.max_hwids,
        "premium": False,
    }
    headers = {"Content-Type": "application/json", "x-api-key": cfg.soteria_api_key}
    timeout = aiohttp.ClientTimeout(total=15)
    async with session.post(url, json=body, headers=headers, timeout=timeout) as resp:
        text = await resp.text()
        if resp.status != 200:
            reason = SOTERIA_STATUS_MESSAGES.get(resp.status, f"unexpected HTTP {resp.status}")
            raise KeyServiceError(reason)
    try:
        data = json.loads(text)
    except ValueError as exc:
        raise KeyServiceError("Soteria returned invalid JSON") from exc
    key = data.get("key") if isinstance(data, dict) else None
    if not isinstance(key, str) or not KEY_RE.fullmatch(key):
        # Log the shape of the response, never the key value, so the format can be checked.
        fields = sorted(data) if isinstance(data, dict) else type(data).__name__
        length = len(key) if isinstance(key, str) else None
        is_hex = isinstance(key, str) and all(c in "0123456789abcdefABCDEF" for c in key)
        log.warning(
            "Soteria response shape: top-level fields=%s, key type=%s, key length=%s, key is hex=%s",
            fields,
            type(key).__name__,
            length,
            is_hex,
        )
        raise KeyServiceError("the Soteria response did not contain a key in the expected format")
    return key


def build_key_log_payload(
    user_id: str, user_name: str, issued_at: datetime, expires: datetime, title: str = "Key issued"
) -> dict:
    """Discord webhook body for one issued key. The key itself is never included."""
    return {
        "username": "Project Monterey",
        "embeds": [
            {
                "title": title,
                "color": 0x9B59B6,
                "fields": [
                    {"name": "User", "value": f"{user_name} (`{user_id}`)", "inline": False},
                    {"name": "Issued (UTC)", "value": format_expiry(issued_at), "inline": True},
                    {"name": "Expires (UTC)", "value": format_expiry(expires), "inline": True},
                ],
            }
        ],
        "allowed_mentions": {"parse": []},
    }


async def send_key_log(session: aiohttp.ClientSession, url: str, payload: dict) -> None:
    """Post the log entry. Failures are logged and never block the user's key."""
    timeout = aiohttp.ClientTimeout(total=10)
    try:
        async with session.post(url, json=payload, timeout=timeout) as resp:
            if resp.status not in (200, 204):
                log.warning("Key log webhook answered HTTP %s", resp.status)
    except (aiohttp.ClientError, asyncio.TimeoutError):
        log.warning("Key log webhook could not be reached")


class PanelView(discord.ui.View):
    """Buttons on the key panel. timeout=None and fixed custom_ids keep them working after restarts."""

    def __init__(self, bot: "KeyBot") -> None:
        super().__init__(timeout=None)
        self.bot = bot

    @discord.ui.button(label="Get Key", style=discord.ButtonStyle.success, custom_id="monterey:get_key")
    async def get_key(self, interaction: discord.Interaction, button: discord.ui.Button) -> None:
        await self.bot.handle_key(interaction)

    @discord.ui.button(label="Key Status", style=discord.ButtonStyle.secondary, custom_id="monterey:key_status")
    async def key_status(self, interaction: discord.Interaction, button: discord.ui.Button) -> None:
        await self.bot.handle_keystatus(interaction)


class ChatKeyView(discord.ui.View):
    """The single button of the chat panel, independent from the Soteria key panel."""

    def __init__(self, bot: "KeyBot") -> None:
        super().__init__(timeout=None)
        self.bot = bot

    @discord.ui.button(label="Chat Key", style=discord.ButtonStyle.primary, custom_id="monterey:chat_key")
    async def chat_key(self, interaction: discord.Interaction, button: discord.ui.Button) -> None:
        await self.bot.handle_chat_key(interaction)


class KeyBot(discord.Client):
    def __init__(self, cfg: Config, store: KeyStore) -> None:
        super().__init__(intents=discord.Intents.default())
        self.cfg = cfg
        self.store = store
        self.tree = app_commands.CommandTree(self)
        self.session: aiohttp.ClientSession | None = None
        self._background_tasks: set[asyncio.Task] = set()

        @self.tree.command(name="panel", description="[Admin] Post the key panel in this channel")
        @app_commands.default_permissions(administrator=True)
        async def panel_command(interaction: discord.Interaction) -> None:
            await self.handle_panel(interaction)

        @self.tree.command(name="keyinfo", description="[Admin] Show a user's key expiry")
        @app_commands.default_permissions(administrator=True)
        @app_commands.describe(user="The user to look up")
        async def keyinfo_command(interaction: discord.Interaction, user: discord.User) -> None:
            await self.handle_keyinfo(interaction, user)

        @self.tree.command(name="resetuser", description="[Admin] Clear a user's stored key so they can get a new one")
        @app_commands.default_permissions(administrator=True)
        @app_commands.describe(user="The user to reset")
        async def resetuser_command(interaction: discord.Interaction, user: discord.User) -> None:
            await self.handle_resetuser(interaction, user)

        @self.tree.command(name="genkey", description="[Admin] Generate a key with a chosen lifetime")
        @app_commands.default_permissions(administrator=True)
        @app_commands.describe(hours="Lifetime in hours, 1 to 720 (default 24)")
        async def genkey_command(
            interaction: discord.Interaction,
            hours: app_commands.Range[int, 1, 720] = 24,
        ) -> None:
            await self.handle_genkey(interaction, hours)

        @self.tree.command(name="chatpanel", description="[Admin] Post the chat key panel in this channel")
        @app_commands.default_permissions(administrator=True)
        async def chatpanel_command(interaction: discord.Interaction) -> None:
            await self.handle_chat_panel(interaction)

        @self.tree.command(name="chatreset", description="[Admin] Remove a user's chat key and Roblox link")
        @app_commands.default_permissions(administrator=True)
        @app_commands.describe(user="The user to reset")
        async def chatreset_command(interaction: discord.Interaction, user: discord.User) -> None:
            await self.handle_chat_reset(interaction, user)

    async def setup_hook(self) -> None:
        self.session = aiohttp.ClientSession()
        self.add_view(PanelView(self))
        self.add_view(ChatKeyView(self))
        if self.cfg.guild_id:
            guild = discord.Object(id=self.cfg.guild_id)
            self.tree.copy_global_to(guild=guild)
            try:
                await self.tree.sync(guild=guild)
                # Guild sync does not remove global commands left by earlier runs, such as a /key
                # that no longer exists. Clear them so Discord stops offering commands we cannot handle.
                self.tree.clear_commands(guild=None)
                await self.tree.sync()
                return
            except discord.Forbidden:
                log.error(
                    "Cannot sync commands to guild %s (error 50001 Missing Access). The bot is not "
                    "on that server, or it was invited without the applications.commands scope. "
                    "Invite it again with scopes bot and applications.commands, or remove GUILD_ID. "
                    "Falling back to global commands, which can take up to an hour to appear.",
                    self.cfg.guild_id,
                )
        await self.tree.sync()

    async def on_ready(self) -> None:
        log.info("Logged in as %s", self.user)

    async def close(self) -> None:
        if self.session is not None:
            await self.session.close()
        await super().close()

    def is_admin(self, user: discord.abc.User) -> bool:
        return user.id in self.cfg.admin_ids

    async def _deny_if_not_admin(self, interaction: discord.Interaction) -> bool:
        if self.is_admin(interaction.user):
            return False
        await interaction.response.send_message(MSG_ADMIN_ONLY, ephemeral=True)
        return True

    async def handle_panel(self, interaction: discord.Interaction) -> None:
        if await self._deny_if_not_admin(interaction):
            return
        channel = interaction.channel
        if not isinstance(channel, discord.abc.Messageable):
            await interaction.response.send_message(MSG_NO_PANEL_CHANNEL, ephemeral=True)
            return
        embed = discord.Embed(title=PANEL_TITLE, description=PANEL_TEXT, color=discord.Color.purple())
        await channel.send(embed=embed, view=PanelView(self))
        await interaction.response.send_message(MSG_PANEL_POSTED, ephemeral=True)

    async def handle_keyinfo(self, interaction: discord.Interaction, user: discord.User) -> None:
        if await self._deny_if_not_admin(interaction):
            return
        now = datetime.now(timezone.utc)
        async with self.store.lock:
            existing = self.store.active(str(user.id), now)
        if existing is None:
            text = f"{user.mention} has no active key."
        else:
            _, expires = existing
            text = f"{user.mention}'s key is valid for {human_remaining(expires - now)}."
        await interaction.response.send_message(text, ephemeral=True)

    async def handle_resetuser(self, interaction: discord.Interaction, user: discord.User) -> None:
        if await self._deny_if_not_admin(interaction):
            return
        now = datetime.now(timezone.utc)
        async with self.store.lock:
            removed = self.store.remove(str(user.id), now)
        if removed:
            text = (
                f"Removed the stored key record for {user.mention}. They can press **Get Key** to receive a new one.\n"
                "Important: the old key stays valid in Soteria until it expires. This bot cannot revoke it, "
                "because Soteria does not return a key ID when a key is created."
            )
        else:
            text = f"{user.mention} has no stored key."
        await interaction.response.send_message(text, ephemeral=True)

    async def handle_genkey(self, interaction: discord.Interaction, hours: int) -> None:
        """Admin-only. The key is shown only to the admin and is not stored as any user's key."""
        if await self._deny_if_not_admin(interaction):
            return
        await interaction.response.defer(ephemeral=True, thinking=True)
        now = datetime.now(timezone.utc)
        expires = now + timedelta(hours=hours)
        admin = interaction.user
        try:
            assert self.session is not None
            key = await generate_key(
                self.session, self.cfg, str(admin.id), expires, label=f"adm-{admin.id}"
            )
        except KeyServiceError as exc:
            log.warning("Admin key generation failed for admin %s: %s", admin.id, exc)
            message = f"Could not create a key: {exc}. Try again later."
        except (aiohttp.ClientError, asyncio.TimeoutError):
            log.warning("Soteria unreachable for admin key generation")
            message = MSG_SOTERIA_UNREACHABLE
        else:
            message = f"Key generated, valid for {human_remaining(expires - now)}:\n`{key}`"
            if self.cfg.webhook_url:
                payload = build_key_log_payload(
                    str(admin.id), admin.display_name, now, expires, title="Key generated by admin"
                )
                task = asyncio.create_task(send_key_log(self.session, self.cfg.webhook_url, payload))
                self._background_tasks.add(task)
                task.add_done_callback(self._background_tasks.discard)
        await interaction.followup.send(message, ephemeral=True)

    async def handle_keystatus(self, interaction: discord.Interaction) -> None:
        user_id = str(interaction.user.id)
        now = datetime.now(timezone.utc)
        async with self.store.lock:
            existing = self.store.active(user_id, now)
        if existing is None:
            message = MSG_NO_ACTIVE_KEY
        else:
            _, expires = existing
            message = f"Your key is valid for {human_remaining(expires - now)}."
        await interaction.response.send_message(message, ephemeral=True)

    async def request_chat_key(self, action: str, user_id: int) -> dict:
        if not self.cfg.bot_secret or self.session is None:
            raise ChatKeyError("chat keys are not configured (BOT_SECRET)")
        url = f"{self.cfg.chat_site_url}/api/bot/keys"
        headers = {"Authorization": f"Bearer {self.cfg.bot_secret}"}
        body = {"action": action, "discord_id": str(user_id)}
        timeout = aiohttp.ClientTimeout(total=15)
        try:
            async with self.session.post(url, json=body, headers=headers, timeout=timeout, allow_redirects=False) as resp:
                data = await resp.json(content_type=None)
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as exc:
            raise ChatKeyError("the chat site could not be reached") from exc
        if resp.status != 200 or not isinstance(data, dict):
            log.warning("Chat site answered HTTP %s to %s", resp.status, action)
            reason = data.get("error") if isinstance(data, dict) else None
            raise ChatKeyError(f"the chat site answered HTTP {resp.status}" + (f" ({reason})" if reason else ""))
        return data

    def is_subscriber(self, interaction: discord.Interaction) -> bool:
        if interaction.guild_id is None or not isinstance(interaction.user, discord.Member):
            return False
        if self.cfg.guild_id and interaction.guild_id != self.cfg.guild_id:
            return False
        return interaction.user.get_role(self.cfg.chat_role_id) is not None

    async def handle_chat_key(self, interaction: discord.Interaction) -> None:
        await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            if not self.is_subscriber(interaction):
                await self.request_chat_key("revoke", interaction.user.id)
                message = f"You need the <@&{self.cfg.chat_role_id}> role to get a chat key."
            else:
                data = await self.request_chat_key("issue", interaction.user.id)
                days, hours = divmod(data["expires_in"] // 3600, 24)
                message = f"Your chat key, valid for {days} d {hours} h:\n`{data['key']}`"
        except ChatKeyError as exc:
            message = f"Could not get a chat key: {exc}. Try again later."
        await interaction.followup.send(message, ephemeral=True, allowed_mentions=discord.AllowedMentions.none())

    async def handle_chat_panel(self, interaction: discord.Interaction) -> None:
        if await self._deny_if_not_admin(interaction):
            return
        channel = interaction.channel
        if not self.cfg.bot_secret:
            await interaction.response.send_message("Set BOT_SECRET in .env first.", ephemeral=True)
            return
        if not isinstance(channel, discord.abc.Messageable):
            await interaction.response.send_message(MSG_NO_PANEL_CHANNEL, ephemeral=True)
            return
        embed = discord.Embed(title=chat_panel_title, description=chat_panel_text, color=discord.Color.blurple())
        await channel.send(embed=embed, view=ChatKeyView(self))
        await interaction.response.send_message(MSG_PANEL_POSTED, ephemeral=True)

    async def handle_chat_reset(self, interaction: discord.Interaction, user: discord.User) -> None:
        if await self._deny_if_not_admin(interaction):
            return
        await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            await self.request_chat_key("reset", user.id)
            message = f"Chat key and Roblox link removed for {user.mention}."
        except ChatKeyError as exc:
            message = f"Could not reset: {exc}."
        await interaction.followup.send(message, ephemeral=True)

    async def handle_key(self, interaction: discord.Interaction) -> None:
        await interaction.response.defer(ephemeral=True, thinking=True)
        user_id = str(interaction.user.id)
        message: str
        async with self.store.lock:
            now = datetime.now(timezone.utc)
            existing = self.store.active(user_id, now)
            if existing is not None:
                key, expires = existing
                message = f"Your key is still valid for {human_remaining(expires - now)}:\n`{key}`"
            else:
                expires = now + self.cfg.key_lifetime
                try:
                    assert self.session is not None
                    key = await generate_key(self.session, self.cfg, user_id, expires)
                except KeyServiceError as exc:
                    log.warning("Key generation failed for user %s: %s", user_id, exc)
                    message = f"Could not create a key: {exc}. Try again later."
                except (aiohttp.ClientError, asyncio.TimeoutError):
                    log.warning("Soteria unreachable for user %s", user_id)
                    message = MSG_SOTERIA_UNREACHABLE
                else:
                    try:
                        self.store.save(user_id, key, expires, now)
                        if self.cfg.webhook_url and self.session is not None:
                            payload = build_key_log_payload(
                                user_id, interaction.user.display_name, now, expires
                            )
                            task = asyncio.create_task(send_key_log(self.session, self.cfg.webhook_url, payload))
                            self._background_tasks.add(task)
                            task.add_done_callback(self._background_tasks.discard)
                        message = f"Key issued. It is valid for {human_remaining(expires - now)}:\n`{key}`"
                    except OSError:
                        log.exception("Could not write key store; issued key not remembered")
                        message = (
                            "Key issued, but the bot could not save it, so pressing **Get Key** again "
                            f"may issue another one. Your key:\n`{key}`"
                        )
        await interaction.followup.send(message, ephemeral=True)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    env = dict(os.environ)
    load_env_file(Path(__file__).resolve().parent / ".env", env)
    cfg = load_config(env)
    if not cfg.admin_ids:
        log.warning("ADMIN_IDS is empty: admin commands will refuse everyone")
    store = KeyStore(cfg.data_file)
    bot = KeyBot(cfg, store)
    bot.run(cfg.discord_token, log_handler=None)


if __name__ == "__main__":
    main()
