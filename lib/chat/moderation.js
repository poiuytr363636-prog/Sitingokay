import { isAdmin } from './access';
import { remove } from './messages';
import { ChatError, command, unseal } from './store';
import { findUsers } from './users';

const kinds = { mute: 'muted', ban: 'banned' };

async function remaining(kind, uid) {
  const seconds = await command('TTL', `orbit:${kind}:${uid}`);
  return seconds === -2 ? 0 : seconds;
}

export async function sanctions(uid) {
  const [muted, banned] = await Promise.all([remaining('muted', uid), remaining('banned', uid)]);
  return { uid, muted, banned };
}

export async function listSanctions() {
  const uids = (await command('SMEMBERS', 'orbit:sanctioned')).map(Number);
  const states = await Promise.all(uids.map(sanctions));
  const active = states.filter((state) => state.muted || state.banned);
  for (const state of states)
    if (!state.muted && !state.banned) await command('SREM', 'orbit:sanctioned', state.uid);
  const users = await findUsers(active.map((state) => state.uid));
  return active.map((state, index) => ({ ...state, name: users[index].display }));
}

export async function punish(uid, type, amount, unit) {
  const key = `orbit:${kinds[type]}:${uid}`;
  const seconds = unit === 'seconds' ? amount : amount * 3600;
  await command('SET', key, 1, ...(seconds ? ['EX', seconds] : []));
  await command('SADD', 'orbit:sanctioned', uid);
  if (type === 'ban') await command('ZREM', 'orbit:online', uid);
}

export async function pardon(uid, type) {
  await command('DEL', `orbit:${kinds[type]}:${uid}`);
}

export async function purge(uid, rooms) {
  const ids = await command('ZREVRANGEBYSCORE', 'orbit:messages', '+inf', '-inf');
  if (!ids.length) return 0;
  const own = [];
  for (let start = 0; start < ids.length; start += 500) {
    const keys = ids.slice(start, start + 500).map((id) => `orbit:event:${id}`);
    const values = await command('MGET', ...keys);
    own.push(...values.map((value, index) => unseal(value, keys[index])).filter((message) => message?.uid === uid && (!rooms || Object.hasOwn(rooms, message.room))));
  }
  for (let start = 0; start < own.length; start += 20)
    await Promise.all(own.slice(start, start + 20).map((message) => remove(message.room, message.id)));
  return own.length;
}

export async function requireAllowed(uid, path) {
  if (await isAdmin(uid)) return;
  if (await command('EXISTS', `orbit:banned:${uid}`)) throw new ChatError('Вы заблокированы администратором.', 403);
  if (!['send', 'edit', 'react', 'upload', 'cfgup'].includes(path)) return;
  if (await command('EXISTS', `orbit:muted:${uid}`)) throw new ChatError('Администратор выдал вам мут.', 403);
}
