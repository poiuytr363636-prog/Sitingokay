import { randomBytes } from 'node:crypto';
import { encrypt, seal } from '../security';
import { ChatError, command, read } from './store';
import { track } from './stats';
import { issueToken } from './users';

const lifetime = 7 * 24 * 60 * 60;

export function keysRequired() {
  return Boolean(process.env.BOT_SECRET?.length >= 32);
}

async function describe(discord, created) {
  const record = `orbit:chatkey:${discord}`;
  const [stored, remaining] = await Promise.all([read(record), command('TTL', record)]);
  if (!stored || remaining <= 0) return null;
  return { key: stored.key, expires_in: remaining, created };
}

export async function issueKey(discord) {
  await command('SADD', 'orbit:keyholders', discord);
  const current = await describe(discord, false);
  if (current) return current;
  const key = `orbit-${randomBytes(16).toString('hex')}`;
  const record = `orbit:chatkey:${discord}`;
  if (!(await command('SET', record, encrypt({ key }, record), 'EX', lifetime, 'NX'))) return describe(discord, false);
  await command('SET', `orbit:keyhash:${seal(key)}`, discord, 'EX', lifetime);
  await track('keys');
  return { key, expires_in: lifetime, created: true };
}

export async function revokeKey(discord, unlink) {
  const [current, uid] = await Promise.all([describe(discord, false), command('GET', `orbit:link:${discord}`)]);
  if (current) await command('DEL', `orbit:keyhash:${seal(current.key)}`);
  await command('DEL', `orbit:chatkey:${discord}`);
  if (!uid) {
    if (unlink) await command('SREM', 'orbit:keyholders', discord);
    return { uid: null };
  }
  await command('DEL', `orbit:access:${uid}`);
  if (!unlink) return { uid: Number(uid) };
  await command('DEL', `orbit:link:${discord}`, `orbit:owner:${uid}`, `orbit:token:${uid}`);
  await command('SREM', 'orbit:keyholders', discord);
  return { uid: Number(uid) };
}

export async function keyStatus(discord) {
  const [current, uid] = await Promise.all([describe(discord, false), command('GET', `orbit:link:${discord}`)]);
  return { active: Boolean(current), expires_in: current?.expires_in || 0, uid: uid ? Number(uid) : null };
}

export async function activateKey(uid, body) {
  const key = typeof body.key === 'string' ? body.key.trim() : '';
  const discord = key && await command('GET', `orbit:keyhash:${seal(key)}`);
  const remaining = discord ? await command('TTL', `orbit:chatkey:${discord}`) : 0;
  if (!discord || remaining <= 0) throw new ChatError('Ключ неверный или истёк.', 401, { auth: 'key' });
  const link = `orbit:link:${discord}`;
  const linked = await command('SET', link, uid, 'NX');
  if (!linked && Number(await command('GET', link)) !== uid) throw new ChatError('Этот ключ уже привязан к другому аккаунту Roblox.', 403);
  const owner = `orbit:owner:${uid}`;
  if (!(await command('SET', owner, discord, 'NX')) && await command('GET', owner) !== discord) {
    if (linked) await command('DEL', link);
    throw new ChatError('Этот аккаунт Roblox привязан к другому Discord. Напишите администратору.', 403);
  }
  await command('SET', `orbit:access:${uid}`, discord, 'EX', remaining);
  await command('SADD', 'orbit:keyholders', discord);
  await track('logins');
  return { token: await issueToken(uid, false), expires_in: remaining };
}

export async function isAdmin(uid) {
  const admins = (process.env.ADMIN_DISCORD_IDS || '').split(/[,\s]+/).filter(Boolean);
  if (!keysRequired() || !admins.length) return false;
  const discord = await command('GET', `orbit:access:${uid}`);
  return admins.includes(String(discord));
}

export async function requireAccess(uid) {
  if (!keysRequired()) return;
  if (!(await command('EXISTS', `orbit:access:${uid}`))) throw new ChatError('Нужен ключ из Discord.', 401, { auth: 'key' });
}

export async function listKeys() {
  const holders = await command('SMEMBERS', 'orbit:keyholders');
  return Promise.all(holders.map(async (discord) => ({ discord, ...await keyStatus(discord) })));
}
