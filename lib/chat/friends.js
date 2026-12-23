import { ChatError, command } from './store';
import { findUsers, onlineUids, parseUid, summary } from './users';

function members(kind, uid) {
  return command('SMEMBERS', `orbit:${kind}:${uid}`);
}

export async function areFriends(uid, other) {
  return Boolean(await command('SISMEMBER', `orbit:friends:${uid}`, other));
}

async function version(uid) {
  return Number(await command('GET', `orbit:friendver:${uid}`)) || 0;
}

async function describe(uids, online) {
  const users = await findUsers(uids);
  return users.map((user) => ({ ...summary(user), bio: user.bio || '', online: online.has(user.uid) }));
}

export async function friendState(uid) {
  const [incoming, friends, active, ver, blocked] = await Promise.all([members('incoming', uid), members('friends', uid), onlineUids(), version(uid), members('blocked', uid)]);
  const online = new Set(active);
  return { ver, online: friends.map(Number).filter((id) => online.has(id)), incoming: await describe(incoming, online), blocked: blocked.map(Number) };
}

export async function friendList(uid) {
  const [friends, incoming, outgoing, active, ver, blocked] = await Promise.all([members('friends', uid), members('incoming', uid), members('outgoing', uid), onlineUids(), version(uid), members('blocked', uid)]);
  const online = new Set(active);
  const users = await findUsers(friends);
  return {
    ver,
    friends: users.map((user) => ({ ...summary(user), bio: user.bio || '', online: online.has(user.uid), place: online.has(user.uid) ? user.place : null, job: online.has(user.uid) ? user.job : null })),
    incoming: await describe(incoming, online),
    outgoing: await describe(outgoing, online),
    blocked: await describe(blocked, online),
  };
}

export async function isBlocked(owner, other) {
  return Boolean(await command('SISMEMBER', `orbit:blocked:${owner}`, other));
}

function bump(uid, other) {
  return Promise.all([command('INCR', `orbit:friendver:${uid}`), command('INCR', `orbit:friendver:${other}`)]);
}

async function forget(uid, other) {
  for (const [left, right] of [[uid, other], [other, uid]])
    for (const kind of ['incoming', 'outgoing'])
      await command('SREM', `orbit:${kind}:${left}`, right);
}

async function befriend(uid, other) {
  await forget(uid, other);
  await command('SADD', `orbit:friends:${uid}`, other);
  await command('SADD', `orbit:friends:${other}`, uid);
  await bump(uid, other);
  return { text: 'Теперь вы друзья.' };
}

export async function friendAction(uid, action, body) {
  const other = parseUid(body.uid);
  if (other === uid) throw new ChatError('Нельзя добавить себя.');
  if (action === 'block') {
    await forget(uid, other);
    await command('SREM', `orbit:friends:${uid}`, other);
    await command('SREM', `orbit:friends:${other}`, uid);
    await command('SADD', `orbit:blocked:${uid}`, other);
    await bump(uid, other);
    return { text: 'Игрок заблокирован.' };
  }
  if (action === 'unblock') {
    await command('SREM', `orbit:blocked:${uid}`, other);
    return { text: 'Игрок разблокирован.' };
  }
  const incoming = await command('SISMEMBER', `orbit:incoming:${uid}`, other);
  if (action === 'accept') {
    if (!incoming) throw new ChatError('Заявка не найдена.', 404);
    return befriend(uid, other);
  }
  if (action === 'request' || action === 'add') {
    if (await isBlocked(uid, other) || await isBlocked(other, uid)) throw new ChatError('Заявку этому игроку отправить нельзя.', 403);
    if (await areFriends(uid, other)) return { text: 'Вы уже друзья.' };
    if (incoming) return befriend(uid, other);
    await command('SADD', `orbit:outgoing:${uid}`, other);
    await command('SADD', `orbit:incoming:${other}`, uid);
    await bump(uid, other);
    return { text: 'Заявка отправлена.' };
  }
  if (!['decline', 'cancel', 'remove'].includes(action)) throw new ChatError('Неизвестное действие.', 404);
  await forget(uid, other);
  if (action === 'remove') {
    await command('SREM', `orbit:friends:${uid}`, other);
    await command('SREM', `orbit:friends:${other}`, uid);
  }
  await bump(uid, other);
  return { text: 'Готово.' };
}
