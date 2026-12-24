import { randomBytes } from 'node:crypto';
import { matches, seal } from '../security';
import { ChatError, command, readField, readAll, readFields, writeField } from './store';

const online_window = 30000;

export function parseUid(value) {
  const uid = Number(value);
  if (!Number.isSafeInteger(uid) || uid <= 0) throw new ChatError('Некорректный ID игрока.');
  return uid;
}

export function clean(value, length) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, length) : '';
}

export async function issueToken(uid, exclusive) {
  const token = `${randomBytes(32).toString('hex')}.${randomBytes(32).toString('base64url')}`;
  const stored = await command('SET', `orbit:token:${uid}`, seal(token), ...(exclusive ? ['NX'] : []));
  if (!stored) throw new ChatError('Аккаунт уже привязан к другому устройству.', 401, { auth: 'claimed' });
  return token;
}

export async function register(uid) {
  return { token: await issueToken(uid, true) };
}

export async function startRecovery(uid) {
  const code = `orbit-${randomBytes(5).toString('hex')}`;
  await command('SET', `orbit:code:${uid}`, code, 'EX', 600);
  return { code };
}

export async function verifyRecovery(uid) {
  const code = await command('GET', `orbit:code:${uid}`);
  if (!code) throw new ChatError('Код истёк, запросите новый.', 401, { auth: 'expired' });
  const response = await fetch(`https://users.roblox.com/v1/users/${uid}`, { cache: 'no-store' });
  if (!response.ok) throw new ChatError('Roblox временно недоступен.', 503);
  const profile = await response.json();
  if (!profile.description?.includes(code)) throw new ChatError('Код не найден в описании профиля.', 401);
  await command('DEL', `orbit:code:${uid}`);
  return { token: await issueToken(uid, false) };
}

export async function authorize(uid, token) {
  const stored = await command('GET', `orbit:token:${uid}`);
  if (!stored || !token || !matches(seal(token), stored)) throw new ChatError('Аккаунт не подтверждён.', 401, { auth: 'claimed' });
}

export function findUser(uid) {
  return readField('orbit:users', uid);
}

export async function findUsers(uids) {
  const users = await readFields('orbit:users', uids);
  return users.map((user, index) => user || { uid: Number(uids[index]), name: String(uids[index]), display: String(uids[index]) });
}

export function summary(user) {
  return { uid: user.uid, name: user.name, display: user.display };
}

export async function onlineUids() {
  const ids = await command('ZRANGEBYSCORE', 'orbit:online', Date.now() - online_window, '+inf');
  return ids.map(Number);
}

export async function touch(uid, query) {
  const stored = await findUser(uid);
  const name = clean(query.get('name'), 24) || stored?.name || String(uid);
  const user = { since: Date.now(), ...stored, uid, name, display: clean(query.get('display'), 24) || name, seen: Date.now() };
  const limits = { bio: 120, hub: 24, hid: 12, hv: 12 };
  for (const [field, length] of Object.entries(limits))
    if (query.has(field)) user[field] = clean(query.get(field), length);
  for (const [field, length] of Object.entries({ style: 60, pr: 40, pc: 6 }))
    user[field] = clean(query.get(field), length);
  user.since = Number(query.get('since')) || user.since;
  user.place = Number(query.get('place')) || null;
  user.job = clean(query.get('job'), 64) || null;
  await writeField('orbit:users', uid, user);
  await command('ZADD', 'orbit:online', user.seen, uid);
  return user;
}

export async function directory(query) {
  const [values, active] = await Promise.all([readAll('orbit:users'), onlineUids()]);
  const online = new Set(active);
  const needle = clean(query.get('q'), 32).toLowerCase();
  const offset = Math.max(0, Number(query.get('offset')) || 0);
  const limit = Math.min(30, Number(query.get('limit')) || 30);
  const users = values
    .filter((user) => !needle || `${user.name} ${user.display}`.toLowerCase().includes(needle))
    .filter((user) => query.get('scope') !== 'online' || online.has(user.uid))
    .sort((left, right) => online.has(right.uid) - online.has(left.uid) || right.seen - left.seen);
  return { users: users.slice(offset, offset + limit).map((user) => ({ ...summary(user), online: online.has(user.uid), seen: user.seen })), total: users.length };
}
