import { isAdmin } from './access';
import { punish } from './moderation';
import { clean } from './users';
import { command, read, write } from './store';

const settingsKey = 'orbit:shield:settings';
const life = 365 * 24 * 60 * 60;

const defaults = { automute: false, hours: 24, auto: [] };

export async function shieldSettings() {
  const stored = (await read(settingsKey)) || {};
  const hours = Math.min(720, Math.max(1, Math.floor(Number(stored.hours)) || defaults.hours));
  return { automute: Boolean(stored.automute), hours, auto: Array.isArray(stored.auto) ? stored.auto.slice(-20) : [] };
}

export async function saveShieldSettings(body) {
  const current = await shieldSettings();
  const next = { ...current, automute: Boolean(body.automute), hours: Math.min(720, Math.max(1, Math.floor(Number(body.hours)) || current.hours)) };
  await write(settingsKey, next, life);
  return next;
}

export async function clearFlag(uid) {
  await command('SREM', 'orbit:tampered', uid);
}

export async function reportTamper(uid, body) {
  const flags = Array.isArray(body.flags)
    ? [...new Set(body.flags.filter((flag) => typeof flag === 'string').map((flag) => clean(flag, 40)).filter(Boolean))].slice(0, 10)
    : [];
  const at = new Date().toISOString();
  await write(`orbit:tamper:${uid}`, { flags, at });
  await command('SADD', 'orbit:tampered', uid);
  const settings = await shieldSettings();
  if (!settings.automute || !flags.length || (await isAdmin(uid))) return {};
  await punish(uid, 'mute', settings.hours * 3600, 'seconds');
  const auto = [...settings.auto, { uid, at, flags, hours: settings.hours }].slice(-20);
  await write(settingsKey, { ...settings, auto }, life);
  return { muted: settings.hours };
}
