import { randomBytes } from 'node:crypto';
import { areFriends } from './friends';
import { findGroup } from './rooms';
import { ChatError, command, read, write } from './store';
import { clean, parseUid } from './users';

export function describeGroup(group) {
  return { id: group.id, name: group.name, members: group.members, creator: group.owner, mods: group.mods || [], slow: group.slow || 0 };
}

function save(group) {
  return write(`orbit:group:${group.id}`, group);
}

async function admit(group, uid) {
  if (group.members.length >= 10) throw new ChatError('В группе может быть не больше 10 человек.');
  group.members.push(uid);
  await command('SADD', `orbit:memberships:${uid}`, group.id);
}

async function expel(group, uid) {
  group.members = group.members.filter((id) => id !== uid);
  group.mods = group.mods?.filter((id) => id !== uid);
  await command('SREM', `orbit:memberships:${uid}`, group.id);
  await command('HDEL', `orbit:unread:${uid}`, `grp:${group.id}`);
}

async function invite(group, uid, list) {
  let added = 0;
  let skipped = 0;
  for (const other of [...new Set((Array.isArray(list) ? list : []).map(parseUid))]) {
    if (group.members.includes(other)) continue;
    if (group.members.length >= 10 || !(await areFriends(uid, other))) { skipped++; continue; }
    await admit(group, other);
    added++;
  }
  return { added, skipped };
}

export async function createGroup(uid, body) {
  const group = { id: randomBytes(6).toString('hex'), name: clean(body.name, 32) || 'Группа', owner: uid, members: [] };
  await admit(group, uid);
  await invite(group, uid, body.members);
  await save(group);
  await command('ZADD', 'orbit:rooms', Date.now(), `grp:${group.id}`);
  return { group: describeGroup(group) };
}

export async function joinGroup(uid, body) {
  const code = clean(body.code, 32);
  const invitation = await read(`orbit:invite:${code}`);
  const group = invitation && await findGroup(invitation.id);
  if (!group) throw new ChatError('Приглашение недействительно.', 404);
  if (group.members.includes(uid)) return { id: group.id, name: group.name, already: true };
  if (invitation.uses && await command('INCR', `orbit:invite:${code}:uses`) > invitation.uses) throw new ChatError('Приглашение уже использовано.', 410);
  await admit(group, uid);
  await save(group);
  return { id: group.id, name: group.name };
}

export async function manageGroup(uid, action, body) {
  const group = await findGroup(clean(body.id, 12));
  if (!group?.members.includes(uid)) throw new ChatError('Вы не участник этой группы.', 403);
  const owner = group.owner === uid;
  if (action === 'leave') {
    await expel(group, uid);
    if (!group.members.length) {
      await command('DEL', `orbit:group:${group.id}`);
      return { closed: true };
    }
    if (owner) group.owner = group.members[0];
    await save(group);
    return { closed: false };
  }
  if (action === 'invite') {
    const result = await invite(group, uid, body.uids || [body.uid]);
    await save(group);
    return result;
  }
  const moderator = owner || group.mods?.includes(uid);
  if (action === 'slow' || action === 'timeout') {
    if (!moderator) throw new ChatError('Это могут только модераторы группы.', 403);
    if (action === 'slow') group.slow = Math.min(3600, Math.max(0, Number(body.secs) || 0));
    else {
      const target = parseUid(body.uid);
      if (target === group.owner || (!owner && group.mods?.includes(target))) throw new ChatError('Этому игроку нельзя выдать тайм-аут.', 403);
      group.timeouts = { ...group.timeouts, [target]: Date.now() + Math.min(10080, Math.max(0, Number(body.mins) || 0)) * 60000 };
    }
    await save(group);
    return {};
  }
  if (!owner) throw new ChatError('Это может только владелец группы.', 403);
  if (action === 'invlink') {
    const code = `grp-${randomBytes(6).toString('hex')}`;
    const hours = Math.min(168, Number(body.hours) || 24);
    await write(`orbit:invite:${code}`, { id: group.id, uses: Number(body.uses) || 0 }, hours * 3600);
    await command('EXPIRE', `orbit:invite:${code}:uses`, hours * 3600);
    return { code };
  }
  if (action === 'kick') await expel(group, parseUid(body.uid));
  else if (action === 'mod') {
    const target = parseUid(body.uid);
    if (!group.members.includes(target)) throw new ChatError('Игрок не состоит в группе.');
    group.mods = (group.mods || []).filter((id) => id !== target);
    if (body.on) group.mods.push(target);
  }
  else if (action === 'rename') group.name = clean(body.name, 32) || group.name;
  else if (action === 'icon') group.icon = body.clear ? null : clean(body.image, 32);
  else if (action === 'owner') {
    const next = parseUid(body.uid);
    if (!group.members.includes(next)) throw new ChatError('Игрок не состоит в группе.');
    group.owner = next;
  } else throw new ChatError('Эта функция не поддерживается.', 404);
  await save(group);
  return {};
}
