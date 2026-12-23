import { ChatError, command, read } from './store';

export const public_rooms = { global: 'Общий чат', russian: 'Русский чат', english: 'Английский чат' };

export function directRoom(left, right) {
  return `dm:${Math.min(left, right)}|${Math.max(left, right)}`;
}

export function directPeers(room) {
  const match = /^dm:(\d{1,16})\|(\d{1,16})$/.exec(room);
  return match ? [Number(match[1]), Number(match[2])] : null;
}

export function findGroup(id) {
  return read(`orbit:group:${id}`);
}

export async function openRoom(uid, room) {
  if (Object.hasOwn(public_rooms, room)) return { room, kind: 'global' };
  const peers = directPeers(room);
  if (peers?.includes(uid) && room === directRoom(...peers)) return { room, kind: 'dm', peer: peers.find((id) => id !== uid) };
  if (!/^grp:[0-9a-f]{12}$/.test(room)) throw new ChatError('Комната недоступна.', 403);
  const group = await findGroup(room.slice(4));
  if (!group?.members.includes(uid)) throw new ChatError('Вы не участник этой группы.', 403, { removed: true });
  return { room, kind: 'grp', group };
}

export function recipients(access, uid) {
  if (access.kind === 'dm') return [access.peer];
  if (access.kind === 'grp') return access.group.members.filter((id) => id !== uid);
  return [];
}

export async function allRooms() {
  const rooms = await command('ZREVRANGEBYSCORE', 'orbit:rooms', '+inf', '-inf', 'LIMIT', 0, 200);
  return [...new Set([...Object.keys(public_rooms), ...rooms])];
}
