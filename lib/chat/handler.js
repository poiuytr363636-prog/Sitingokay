import { NextResponse } from 'next/server';
import { activateKey, isAdmin, keysRequired, requireAccess } from './access';
import { guardAction } from './antispam';
import { friendAction, friendList, isBlocked } from './friends';
import { createGroup, joinGroup, listGroups, manageGroup } from './groups';
import { downloadConfig, findImage, gifMeta, gifSheet, gifThumbnail, gifVideo, setArt, thumbnail, upload, uploadConfig } from './media';
import { preview, searchChats, searchImages, spell } from './search';
import { edit, findMessage, pin, react, remove, send, typing } from './messages';
import { poll } from './poll';
import { pardon, punish, purge, requireAllowed } from './moderation';
import { openRoom } from './rooms';
import { ChatError, command } from './store';
import { reportTamper } from './shield';
import { authorize, clean, directory, findUser, issueToken, parseUid, register, startRecovery, touch, verifyRecovery } from './users';
import { admit, recordVisitor } from '../visitors';
import { openBody, openBodyV2, openQueryV2, readEnvelope, readEnvelopeV2, sealResponse, shieldKeys, shieldSecret } from '../shield';
import { configured } from '../security';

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
  upload: ({ uid, body }) => upload(uid, body),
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

function respond(body, status = 200, seal = null) {
  const payload = { ok: status === 200, ...body };
  if (seal) {
    return NextResponse.json({ r: sealResponse(seal.keys, seal.nonceText, JSON.stringify(payload)) }, {
      status,
      headers: { 'Cache-Control': 'no-store', 'X-Aether-Shield': '2' },
    });
  }
  return NextResponse.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readRaw(request) {
  if (Number(request.headers.get('content-length')) > 4400000) throw new ChatError('Слишком большой запрос.', 413);
  const raw = await request.text();
  if (raw.length > 4400000) throw new ChatError('Слишком большой запрос.', 413);
  return raw;
}

function parseBody(raw) {
  try {
    return JSON.parse(raw || '{}') || {};
  } catch {
    throw new ChatError('Некорректный JSON.');
  }
}

async function unlocked(request, path, secret, raw) {
  const envelope = readEnvelope(request, path, secret, raw);
  if (envelope.error) throw new ChatError(envelope.error, envelope.status);
  if (request.method === 'POST') {
    const fresh = await command('SET', `orbit:nonce:${envelope.nonceText}`, 1, 'NX', 'EX', 300);
    if (!fresh) throw new ChatError('Этот запрос уже отправляли.', 401);
  }
  return envelope.nonce;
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
  const minutes = body.minutes ?? Number(body.hours) * 60;
  await punish(target, type, Math.min(525600, Math.max(0, Math.floor(Number(minutes)) || 0)) * 60, 'seconds');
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
  if (scope === 'shield') return ({ uid, body }) => reportTamper(uid, body);
  return null;
}

export async function handle(request, context) {
  let seal = null;
  try {
    if (!configured()) throw new ChatError('Чат не настроен.', 503);
    const path = (await context.params).path.join('/');
    const ip = await admit(request);
    const token = request.headers.get('x-aether-token');
    const secret = shieldSecret(token);
    const shielded = Boolean(secret) && request.headers.get('x-aether-shield') === '2';
    let query = new URL(request.url).searchParams;
    let raw = request.method === 'POST' ? await readRaw(request) : '';
    if (shielded) {
      const keys = shieldKeys(secret);
      const sealedQuery = query.get('x') || '';
      if (sealedQuery.length > 4096) throw new ChatError('Слишком длинный запрос.', 413);
      const sealedBody = raw ? String(parseBody(raw).e || '') : '';
      const envelope = readEnvelopeV2(request, path, keys, sealedQuery, sealedBody);
      if (envelope.error) throw new ChatError(envelope.error, envelope.status);
      if (sealedBody) {
        const fresh = await command('SET', `orbit:nonce:${envelope.nonceText}`, 1, 'NX', 'EX', 300);
        if (!fresh) throw new ChatError('Этот запрос уже отправляли.', 401);
      }
      let opened;
      try {
        opened = { query: openQueryV2(keys, sealedQuery, envelope.nonce), body: sealedBody ? openBodyV2(keys, sealedBody, envelope.nonce) : '' };
      } catch {
        throw new ChatError('Не удалось расшифровать запрос.', 400);
      }
      query = new URLSearchParams(opened.query);
      raw = opened.body;
      seal = { keys, nonceText: envelope.nonceText };
    }
    const uid = parseUid(query.get('uid'));
    await requireAllowed(uid, path);
    if (request.method === 'POST' && path === 'auth/key') {
      const device = { name: clean(query.get('display') || query.get('name'), 24), ip, country: (request.headers.get('x-vercel-ip-country') || '').slice(0, 8), device: (request.headers.get('user-agent') || '').slice(0, 200) };
      return respond(await activateKey(uid, parseBody(raw), device), 200, seal);
    }
    if (request.method === 'POST' && Object.hasOwn(authentication, path)) {
      if (keysRequired()) throw new ChatError('Нужен ключ доступа.', 401, { auth: 'key' });
      return respond(await authentication[path](uid), 200, seal);
    }
    await requireAccess(uid);
    await authorize(uid, token);
    if (request.method === 'POST' && path === 'auth/shield') return respond({ token: await issueToken(uid, false) }, 200, seal);
    if (!shielded && secret) {
      const envelope = await unlocked(request, path, secret, raw);
      if (request.method === 'POST') {
        try {
          raw = openBody(secret, raw, envelope.nonce);
        } catch {
          throw new ChatError('Не удалось расшифровать запрос.', 400);
        }
      }
    }
    if (request.method === 'GET' && Object.hasOwn(binary, path)) {
      const file = await binary[path](query);
      return new Response(file.bytes, { headers: { 'Content-Type': file.mime, 'Cache-Control': 'private, max-age=3600' } });
    }
    const handler = resolve(request.method, path);
    if (!handler) throw new ChatError('Эта функция пока не поддерживается сервером Orbit.', 404);
    const user = await touch(uid, query);
    await recordVisitor(request, ip, user, Boolean(secret));
    const body = request.method === 'POST' ? parseBody(raw) : {};
    const access = await openRoom(uid, query.get('room') || 'global');
    if (request.method === 'POST') await guardAction(uid, path, body);
    const admin = path === 'poll' || request.method === 'POST' ? await isAdmin(uid) : false;
    const result = await handler({ access, uid, user: { ...user, admin }, body, query });
    return respond(path === 'poll' ? { ...result, admin } : result, 200, seal);
  } catch (error) {
    if (error instanceof ChatError) return respond({ error: error.message, ...error.details }, error.status, seal);
    console.error(error);
    return respond({ error: 'Чат пока недоступен.' }, 503, seal);
  }
}
