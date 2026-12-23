import { NextResponse } from 'next/server';
import { activateKey, isAdmin, keysRequired, requireAccess } from '../../../../lib/chat/access';
import { guardAction } from '../../../../lib/chat/antispam';
import { friendAction, friendList, isBlocked } from '../../../../lib/chat/friends';
import { createGroup, joinGroup, listGroups, manageGroup } from '../../../../lib/chat/groups';
import { downloadConfig, findImage, gifMeta, gifSheet, gifThumbnail, gifVideo, setArt, thumbnail, upload, uploadConfig } from '../../../../lib/chat/media';
import { preview, searchChats, searchImages, spell } from '../../../../lib/chat/search';
import { edit, findMessage, pin, react, remove, send, typing } from '../../../../lib/chat/messages';
import { poll } from '../../../../lib/chat/poll';
import { pardon, punish, purge, requireAllowed } from '../../../../lib/chat/moderation';
import { openRoom } from '../../../../lib/chat/rooms';
import { ChatError } from '../../../../lib/chat/store';
import { authorize, directory, findUser, parseUid, register, startRecovery, touch, verifyRecovery } from '../../../../lib/chat/users';
import { admit, recordVisitor } from '../../../../lib/visitors';
import { configured } from '../../../../lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const authentication = { 'auth/register': register, 'auth/start': startRecovery, 'auth/verify': verifyRecovery };

const reading = {
  poll: ({ access, uid, query }) => poll(access, uid, query),
  typing: ({ access, uid, query }) => typing(access.room, uid, query.get('t') === '1'),
  users: ({ query }) => directory(query),
  search: ({ query }) => searchImages(query),
  searchall: ({ uid, query }) => searchChats(uid, query.get('q')),
  preview: ({ query }) => preview(query.get('link')),
  spell: ({ query }) => spell(query.get('w')),
  gifmeta: ({ query }) => gifMeta(query.get('id')),
  friends: ({ uid }) => friendList(uid),
  cfg: ({ query }) => downloadConfig(query.get('id')),
  img: async ({ query }) => findImage(query.get('id')),
  profile: async ({ query }) => {
    const user = await findUser(parseUid(query.get('target')));
    return { user: user && { ...user, place: undefined, job: undefined } };
  },
};

const writing = {
  send: async ({ access, user, body }) => {
    if (access.kind === 'dm' && !user.admin && await isBlocked(access.peer, user.uid)) throw new ChatError('Этот игрок вас заблокировал.', 403);
    return send(access, user, body);
  },
  edit: ({ access, uid, body }) => edit(access, uid, body),
  react: ({ access, uid, body }) => react(access, uid, body),
  pin: ({ access, body }) => pin(access, body, true),
  unpin: ({ access, body }) => pin(access, body, false),
  upload: ({ body }) => upload(body),
  cfgup: ({ body }) => uploadConfig(body),
  group: ({ uid, body }) => createGroup(uid, body),
  'group/join': ({ uid, body }) => joinGroup(uid, body),
  'profile/art': ({ uid, body }) => setArt(uid, body),
  delete: async ({ access, uid, user, body }) => {
    const message = await findMessage(access.room, body.id);
    const moderator = access.group && (access.group.owner === uid || access.group.mods?.includes(uid));
    if (message.uid !== uid && !moderator && !user.admin) throw new ChatError('Можно удалить только своё сообщение.', 403);
    await remove(access.room, message.id);
    return {};
  },
};

const binary = {
  imgraw: async (query) => {
    const image = await findImage(query.get('id'));
    return { mime: image.mime, bytes: Buffer.from(image.data, 'base64') };
  },
  thumb: (query) => thumbnail(query.get('u')),
  gifthumb: (query) => gifThumbnail(query.get('u')),
  gifvid: (query) => gifVideo(query.get('u')),
  gifsheet: (query) => gifSheet(query.get('id')),
};

function respond(body, status = 200) {
  return NextResponse.json({ ok: status === 200, ...body }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > 4400000) throw new ChatError('Слишком большой запрос.', 413);
  const raw = await request.text();
  if (raw.length > 4400000) throw new ChatError('Слишком большой запрос.', 413);
  try {
    return JSON.parse(raw || '{}') || {};
  } catch {
    throw new ChatError('Некорректный JSON.');
  }
}

async function moderate(user, action, body) {
  if (!user.admin) throw new ChatError('Это может только администратор.', 403);
  if (action === 'groups') return { list: await listGroups() };
  const target = parseUid(body.uid);
  if (action === 'purge') return { removed: await purge(target) };
  if (!['mute', 'ban', 'unmute', 'unban'].includes(action)) throw new ChatError('Неизвестное действие.', 404);
  const type = action.replace('un', '');
  if (action.startsWith('un')) {
    await pardon(target, type);
    return {};
  }
  if (await isAdmin(target)) throw new ChatError('Администратора наказать нельзя.', 403);
  await punish(target, type, Math.min(8760, Math.max(0, Math.floor(Number(body.hours)) || 0)));
  return {};
}

function resolve(method, path) {
  if (method === 'GET') return Object.hasOwn(reading, path) ? reading[path] : null;
  if (Object.hasOwn(writing, path)) return writing[path];
  const [scope, action, extra] = path.split('/');
  if (!action || extra) return null;
  if (scope === 'friend') return ({ uid, body }) => friendAction(uid, action, body);
  if (scope === 'group') return ({ uid, user, body }) => manageGroup(uid, action, body, user.admin);
  if (scope === 'admin') return ({ user, body }) => moderate(user, action, body);
  return null;
}

async function handle(request, context) {
  try {
    if (!configured()) throw new ChatError('Чат не настроен.', 503);
    const path = (await context.params).path.join('/');
    const query = new URL(request.url).searchParams;
    const ip = await admit(request);
    const uid = parseUid(query.get('uid'));
    await requireAllowed(uid, path);
    if (request.method === 'POST' && path === 'auth/key') return respond(await activateKey(uid, await readBody(request)));
    if (request.method === 'POST' && Object.hasOwn(authentication, path)) {
      if (keysRequired()) throw new ChatError('Нужен ключ из Discord.', 401, { auth: 'key' });
      return respond(await authentication[path](uid));
    }
    await requireAccess(uid);
    await authorize(uid, request.headers.get('x-aether-token'));
    if (request.method === 'GET' && Object.hasOwn(binary, path)) {
      const file = await binary[path](query);
      return new Response(file.bytes, { headers: { 'Content-Type': file.mime, 'Cache-Control': 'private, max-age=3600' } });
    }
    const handler = resolve(request.method, path);
    if (!handler) throw new ChatError('Эта функция пока не поддерживается сервером Orbit.', 404);
    const user = await touch(uid, query);
    await recordVisitor(request, ip, user);
    const body = request.method === 'POST' ? await readBody(request) : {};
    const access = await openRoom(uid, query.get('room') || 'global');
    if (request.method === 'POST') await guardAction(uid, path, body);
    const admin = path === 'poll' || request.method === 'POST' ? await isAdmin(uid) : false;
    const result = await handler({ access, uid, user: { ...user, admin }, body, query });
    return respond(path === 'poll' ? { ...result, admin } : result);
  } catch (error) {
    if (error instanceof ChatError) return respond({ error: error.message, ...error.details }, error.status);
    console.error(error);
    return respond({ error: 'Чат пока недоступен.' }, 503);
  }
}

export { handle as GET, handle as POST };
