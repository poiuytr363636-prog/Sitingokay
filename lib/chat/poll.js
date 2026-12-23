import { friendState } from './friends';
import { describeGroup } from './groups';
import { history, markRead, pinned, previews, receipts, unreadRooms } from './messages';
import { directRoom, findGroup } from './rooms';
import { command } from './store';
import { findUsers, onlineUids, summary } from './users';

async function directList(uid, unread) {
  const peers = await command('SMEMBERS', `orbit:dms:${uid}`);
  const rooms = peers.map((peer) => directRoom(uid, Number(peer)));
  const [users, last] = await Promise.all([findUsers(peers), previews(rooms)]);
  return users.map((user, index) => ({ ...summary(user), unread: unread[rooms[index]] || 0, last: last[index] }));
}

async function groupList(uid, unread) {
  const ids = await command('SMEMBERS', `orbit:memberships:${uid}`);
  const groups = (await Promise.all(ids.map(findGroup))).filter(Boolean);
  const last = await previews(groups.map((group) => `grp:${group.id}`));
  return groups.map((group, index) => ({ ...describeGroup(group), unread: unread[`grp:${group.id}`] || 0, last: last[index] }));
}

export async function poll(access, uid, query) {
  const requested = Number(query.get('after'));
  const after = Number.isFinite(requested) ? requested : -1;
  const { messages, last } = await history(access.room, after);
  if (query.has('peek')) return { messages: [], last, count: after < 0 ? 0 : messages.filter((message) => message.type === 'msg' && message.uid !== uid).length };
  if (query.has('lite')) return { messages, last, online: (await onlineUids()).length };
  await markRead(access, uid, last, query.get('seen') === '1');
  const unread = await unreadRooms(uid);
  const active = await onlineUids();
  const users = await findUsers(active.slice(0, 100));
  const [pins, dms, groups, fr, marks] = await Promise.all([pinned(access.room), directList(uid, unread), groupList(uid, unread), friendState(uid), receipts(access, uid)]);
  const group = access.group && { m: access.group.members, n: access.group.name, o: access.group.owner };
  return { messages, last, online: active.length, users: users.map(summary), pinned: pins, dms, groups, group, fr, ...marks };
}
