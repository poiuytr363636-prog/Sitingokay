import { encrypt } from '../security';
import { messagesPerUser } from './limits';
import { recipients } from './rooms';
import { track } from './stats';
import { ChatError, command, read, readAll, readField, readFields, retention, unseal, writeField } from './store';
import { clean, findUsers } from './users';

async function drop(message) {
  await command('DEL', `orbit:event:${message.id}`);
  await command('ZREM', `orbit:events:${message.room}`, message.id);
  await command('ZREM', 'orbit:messages', message.id);
  await command('ZREM', `orbit:messages:${message.uid}`, message.id);
  await command('SREM', `orbit:pins:${message.room}`, message.id);
}

export async function wipeRoom(room) {
  const ids = await command('ZRANGEBYSCORE', `orbit:events:${room}`, '-inf', '+inf');
  for (const id of ids) {
    await command('DEL', `orbit:event:${id}`);
    await command('ZREM', 'orbit:messages', id);
  }
  await command('DEL', `orbit:events:${room}`, `orbit:pins:${room}`, `orbit:reads:${room}`);
  await command('HDEL', 'orbit:last', room);
  await command('ZREM', 'orbit:rooms', room);
}

async function load(ids) {
  const messages = [];
  for (let start = 0; start < ids.length; start += 500) {
    const keys = ids.slice(start, start + 500).map((id) => `orbit:event:${id}`);
    const values = await command('MGET', ...keys);
    messages.push(...values.map((value, index) => unseal(value, keys[index])).filter(Boolean));
  }
  return messages;
}

async function forgetExpired() {
  const oldest = await command('ZRANGEBYSCORE', 'orbit:messages', '-inf', '+inf', 'LIMIT', 0, 5);
  if (!oldest.length) return;
  const values = await command('MGET', ...oldest.map((id) => `orbit:event:${id}`));
  for (const [index, id] of oldest.entries())
    if (!values[index]) await command('ZREM', 'orbit:messages', id);
}

async function enforceLimit(uid, id) {
  const own = `orbit:messages:${uid}`;
  await command('ZADD', 'orbit:messages', id, id);
  await command('ZADD', own, id, id);
  await command('EXPIRE', own, retention);
  const excess = await command('ZREVRANGEBYSCORE', own, '+inf', '-inf', 'LIMIT', messagesPerUser, 50);
  for (const message of await load(excess)) await drop(message);
  for (const stale of excess) {
    await command('ZREM', own, stale);
    await command('ZREM', 'orbit:messages', stale);
  }
  await forgetExpired();
}

async function append(room, event) {
  const id = await command('INCR', 'orbit:sequence');
  const stored = { ...event, id, room, ts: Date.now() };
  const index = `orbit:events:${room}`;
  const key = `orbit:event:${id}`;
  await command('SET', key, encrypt(stored, key), 'EX', retention);
  await command('ZADD', index, id, id);
  await command('ZREMRANGEBYRANK', index, 0, -20001);
  await command('EXPIRE', index, retention);
  if (event.type === 'msg') await enforceLimit(stored.uid, id);
  return stored;
}

function update(message) {
  const key = `orbit:event:${message.id}`;
  return command('SET', key, encrypt(message, key), 'KEEPTTL');
}

export async function findMessage(room, id) {
  const message = await read(`orbit:event:${Number(id) || 0}`);
  if (!message || message.room !== room || message.type !== 'msg') throw new ChatError('Сообщение не найдено.', 404);
  return message;
}

export async function history(room, after, limit = 100) {
  const index = `orbit:events:${room}`;
  if (after < 0) {
    const ids = await command('ZREVRANGEBYSCORE', index, '+inf', '-inf', 'LIMIT', 0, limit * 2);
    const events = await load(ids.reverse());
    return { messages: events.filter((event) => event.type === 'msg').slice(-limit), last: Number(ids.at(-1)) || 0 };
  }
  const ids = await command('ZRANGEBYSCORE', index, `(${after}`, '+inf', 'LIMIT', 0, 200);
  return { messages: await load(ids), last: Number(ids.at(-1)) || after };
}

async function remember(access, message) {
  const preview = { id: message.id, uid: message.uid, name: message.display, text: message.text.slice(0, 90) || '[вложение]' };
  await writeField('orbit:last', access.room, preview);
  await command('ZADD', 'orbit:rooms', message.ts, access.room);
  for (const other of recipients(access, message.uid)) {
    await command('HINCRBY', `orbit:unread:${other}`, access.room, 1);
    if (access.kind === 'dm') await command('SADD', `orbit:dms:${other}`, message.uid);
  }
  if (access.kind === 'dm') await command('SADD', `orbit:dms:${message.uid}`, access.peer);
}

async function throttle(access, uid) {
  if (access.kind !== 'grp') return;
  const { group } = access;
  const until = group.timeouts?.[uid] || 0;
  if (until > Date.now()) throw new ChatError(`Тайм-аут ещё ${Math.ceil((until - Date.now()) / 60000)} мин.`, 403);
  if (!group.slow || group.owner === uid || group.mods?.includes(uid)) return;
  if (!(await command('SET', `orbit:slow:${group.id}:${uid}`, 1, 'NX', 'EX', group.slow))) throw new ChatError(`Медленный режим: ${group.slow} сек.`, 429);
}

export async function send(access, user, body) {
  await throttle(access, user.uid);
  const text = clean(body.text, 2000);
  const image = body.image ? await read(`orbit:image:${clean(body.image, 32)}`) : null;
  const config = body.cfg ? await read(`orbit:cfg:${clean(body.cfg, 32)}`) : null;
  if (!text && !image && !config) throw new ChatError('Пустое сообщение.');
  const quoted = body.replyTo ? await findMessage(access.room, body.replyTo) : null;
  const message = await append(access.room, {
    type: 'msg',
    uid: user.uid,
    name: user.name,
    display: user.display,
    style: user.style || undefined,
    admin: user.admin || undefined,
    text,
    reply: quoted ? { id: quoted.id, uid: quoted.uid, name: quoted.display, text: quoted.text.slice(0, 90) } : undefined,
    image: image ? { id: image.id, mime: image.mime, w: image.w, h: image.h } : undefined,
    cfg: config ? { id: config.id, name: config.name } : undefined,
  });
  await remember(access, message);
  await track('messages');
  return { message };
}

export async function edit(access, uid, body) {
  const message = await findMessage(access.room, body.id);
  if (message.uid !== uid) throw new ChatError('Можно редактировать только свои сообщения.', 403);
  const text = clean(body.text, 2000);
  if (!text && !message.image && !message.cfg) throw new ChatError('Пустое сообщение.');
  const hist = [...(message.hist || []), message.text].slice(-5);
  await update({ ...message, text, hist, edited: Date.now() });
  await append(access.room, { type: 'edit', target: message.id, text });
  return {};
}

export async function remove(room, id) {
  const message = await findMessage(room, id);
  await drop(message);
  await append(room, { type: 'delete', target: message.id });
}

export async function react(access, uid, body) {
  const message = await findMessage(access.room, body.id);
  const emoji = clean(body.emoji, 64);
  if (!emoji) throw new ChatError('Пустая реакция.');
  const reactions = message.reactions || [];
  const entry = reactions.find((reaction) => reaction.e === emoji) || { e: emoji, u: [] };
  if (!reactions.includes(entry)) {
    if (reactions.length >= 20) throw new ChatError('Слишком много реакций.');
    reactions.push(entry);
  }
  entry.u = entry.u.includes(uid) ? entry.u.filter((id) => id !== uid) : [...entry.u, uid];
  const remaining = reactions.filter((reaction) => reaction.u.length);
  await update({ ...message, reactions: remaining });
  await append(access.room, { type: 'react', target: message.id, reactions: remaining });
  return { reactions: remaining };
}

export async function pinned(room) {
  return load(await command('SMEMBERS', `orbit:pins:${room}`));
}

export async function pin(access, body, enabled) {
  if (access.kind === 'global') throw new ChatError('В общем чате закрепляет только администратор.', 403);
  const message = await findMessage(access.room, body.id);
  await command(enabled ? 'SADD' : 'SREM', `orbit:pins:${access.room}`, message.id);
  await command('EXPIRE', `orbit:pins:${access.room}`, retention);
  return { pinned: await pinned(access.room) };
}

export async function typing(room, uid, active) {
  const key = `orbit:typing:${room}`;
  await command(active ? 'ZADD' : 'ZREM', key, ...(active ? [Date.now(), uid] : [uid]));
  await command('EXPIRE', key, 10);
  const ids = await command('ZRANGEBYSCORE', key, Date.now() - 7000, '+inf');
  const users = await findUsers(ids.filter((id) => Number(id) !== uid));
  return { users: users.map((user) => ({ uid: user.uid, name: user.name, display: user.display })) };
}

export async function unreadRooms(uid) {
  const values = await command('HGETALL', `orbit:unread:${uid}`);
  const counts = {};
  for (let index = 0; index < values.length; index += 2) counts[values[index]] = Number(values[index + 1]);
  return counts;
}

export async function previews(rooms) {
  return readFields('orbit:last', rooms);
}

export async function markRead(access, uid, last, visible) {
  await command('HDEL', `orbit:unread:${uid}`, access.room);
  if (visible) await writeField(`orbit:reads:${access.room}`, uid, { uid, id: last, ts: Date.now() });
}

export async function receipts(access, uid) {
  if (access.kind === 'dm') return { read: await readField(`orbit:reads:${access.room}`, access.peer) };
  if (access.kind !== 'grp') return {};
  const entries = await readAll(`orbit:reads:${access.room}`);
  return { seenby: entries.filter((entry) => entry.uid !== uid) };
}
