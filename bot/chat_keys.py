"""Chat access keys for Project Monterey.

Add to the existing bot, without changing anything else:
  from chat_keys import install_chat_keys      next to the other imports
  install_chat_keys(self)                      in setup_hook, right after the ClientSession is created

Settings in .env: BOT_SECRET (same value as on the site), CHAT_SITE_URL, CHAT_ROLE_ID.
Commands: /chatpanel posts the panel, /chatreset unlinks a user's Roblox account.
"""
from __future__ import annotations

import asyncio
import logging
import os
from pathlib import Path

import aiohttp
import discord
from discord import app_commands

log = logging.getLogger("project_monterey_bot.chat")

panel_title = "Project Monterey: Chat Key"
panel_text = (
    "**1.** You need the subscriber role on this server.\n"
    "**2.** Press **Chat Key**. Only you can see the reply.\n"
    "**3.** Paste the key into the chat window in Roblox. The key works for **7 days** and only for one Roblox account."
)


def read_setting(name: str, default: str = "") -> str:
    value = os.environ.get(name)
    if value:
        return value.strip()
    env_path = Path(__file__).resolve().parent / ".env"
    if not env_path.is_file():
        return default
    for line in env_path.read_text(encoding="utf-8").splitlines():
        found, separator, value = line.strip().partition("=")
        if separator and found.strip() == name:
            return value.strip().strip("\"'") or default
    return default


class ChatKeyError(Exception):
    """The chat site refused the request or could not be reached."""


class ChatKeyService:
    def __init__(self, bot: discord.Client) -> None:
        self.bot = bot
        self.secret = read_setting("BOT_SECRET")
        self.site_url = read_setting("CHAT_SITE_URL", "https://project-monterey.vercel.app").rstrip("/")
        self.role_id = int(read_setting("CHAT_ROLE_ID", "1564373212790399036"))

    async def request(self, action: str, user_id: int) -> dict:
        headers = {"Authorization": f"Bearer {self.secret}"}
        body = {"action": action, "discord_id": str(user_id)}
        timeout = aiohttp.ClientTimeout(total=15)
        try:
            async with self.bot.session.post(f"{self.site_url}/api/bot/keys", json=body, headers=headers, timeout=timeout, allow_redirects=False) as response:
                data = await response.json(content_type=None)
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as error:
            raise ChatKeyError("the chat site could not be reached") from error
        if response.status != 200 or not isinstance(data, dict):
            log.warning("Chat site answered HTTP %s to %s", response.status, action)
            raise ChatKeyError(f"the chat site answered HTTP {response.status}")
        return data

    def is_subscriber(self, interaction: discord.Interaction) -> bool:
        if interaction.guild_id is None or not isinstance(interaction.user, discord.Member):
            return False
        if self.bot.cfg.guild_id and interaction.guild_id != self.bot.cfg.guild_id:
            return False
        return interaction.user.get_role(self.role_id) is not None

    async def handle_key(self, interaction: discord.Interaction) -> None:
        await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            if not self.is_subscriber(interaction):
                await self.request("revoke", interaction.user.id)
                await interaction.followup.send(f"You need the <@&{self.role_id}> role to get a chat key.", ephemeral=True, allowed_mentions=discord.AllowedMentions.none())
                return
            data = await self.request("issue", interaction.user.id)
        except ChatKeyError as error:
            await interaction.followup.send(f"Could not get a key: {error}. Try again later.", ephemeral=True)
            return
        hours = data["expires_in"] // 3600
        await interaction.followup.send(f"Your chat key, valid for {hours // 24} d {hours % 24} h:\n`{data['key']}`", ephemeral=True)

    async def handle_panel(self, interaction: discord.Interaction) -> None:
        if not self.bot.is_admin(interaction.user):
            await interaction.response.send_message("This command is for administrators only.", ephemeral=True)
            return
        embed = discord.Embed(title=panel_title, description=panel_text, color=discord.Color.purple())
        await interaction.channel.send(embed=embed, view=ChatKeyView(self))
        await interaction.response.send_message("Panel posted.", ephemeral=True)

    async def handle_reset(self, interaction: discord.Interaction, user: discord.User) -> None:
        if not self.bot.is_admin(interaction.user):
            await interaction.response.send_message("This command is for administrators only.", ephemeral=True)
            return
        await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            await self.request("reset", user.id)
        except ChatKeyError as error:
            await interaction.followup.send(f"Could not reset: {error}.", ephemeral=True)
            return
        await interaction.followup.send(f"Chat key and Roblox link removed for {user.mention}.", ephemeral=True)


class ChatKeyView(discord.ui.View):
    def __init__(self, service: ChatKeyService) -> None:
        super().__init__(timeout=None)
        self.service = service

    @discord.ui.button(label="Chat Key", style=discord.ButtonStyle.primary, custom_id="monterey:chat_key")
    async def chat_key(self, interaction: discord.Interaction, button: discord.ui.Button) -> None:
        await self.service.handle_key(interaction)


def install_chat_keys(bot: discord.Client) -> None:
    service = ChatKeyService(bot)
    if len(service.secret) < 32:
        log.warning("BOT_SECRET is missing or shorter than 32 characters: chat keys are disabled")
        return
    bot.add_view(ChatKeyView(service))

    @bot.tree.command(name="chatpanel", description="[Admin] Post the chat key panel in this channel")
    @app_commands.default_permissions(administrator=True)
    async def chat_panel(interaction: discord.Interaction) -> None:
        await service.handle_panel(interaction)

    @bot.tree.command(name="chatreset", description="[Admin] Remove a user's chat key and Roblox link")
    @app_commands.default_permissions(administrator=True)
    @app_commands.describe(user="The user to reset")
    async def chat_reset(interaction: discord.Interaction, user: discord.User) -> None:
        await service.handle_reset(interaction, user)
