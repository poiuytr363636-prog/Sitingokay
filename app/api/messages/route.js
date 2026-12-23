import { NextResponse } from 'next/server';
import { authenticated, clientIp, configured, decrypt, encrypt, ipKey, matches, redis, retention } from '../../../lib/security';

export const dynamic = 'force-dynamic';
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Orbit-Key', 'Cache-Control': 'no-store' };

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers });
}

async function inspect(request) {
  if (!configured()) return { error: 'Чат не настроен.', status: 503 };
  const ip = clientIp(request);
  if (!ip) return { error: 'Не удалось проверить подключение.', status: 503 };
  const key = ipKey(ip);
  const minute = Math.floor(Date.now() / 60000);
  const [banned, count] = await redis([['GET', `orbit:ban:${key}`], ['INCR', `orbit:rate:${key}:${minute}`], ['EXPIRE', `orbit:rate:${key}:${minute}`, 120, 'NX'], ['DEL', 'orbit:messages']]);
  if (banned) return { error: 'Доступ заблокирован.', status: 403 };
  if (count > 90) return { error: 'Слишком много запросов.', status: 429 };
  const supplied = request.headers.get('x-orbit-key') || '';
  if (!authenticated(request) && !matches(supplied, process.env.CHAT_ACCESS_KEY)) return { error: 'Неверный ключ чата.', status: 401 };
  return { ip };
}

async function record(request, ip, name, player_id) {
  const now = Date.now();
  const id = ipKey(`${ip}:${player_id || 'unknown'}`);
  const country = request.headers.get('x-vercel-ip-country') || '';
  const visitor = { ip, name: name.slice(0, 24), playerId: player_id, country: country.slice(0, 8), device: (request.headers.get('user-agent') || '').slice(0, 200), seenAt: new Date(now).toISOString() };
  await redis([
    ['SET', `orbit:visitor:${id}`, encrypt(visitor), 'EXAT', Math.floor(now / 1000) + retention],
    ['ZADD', 'orbit:visitors:index', now, id],
    ['ZREMRANGEBYSCORE', 'orbit:visitors:index', '-inf', now - retention * 1000],
    ['EXPIRE', 'orbit:visitors:index', retention],
  ]);
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers });
}

export async function GET(request) {
  try {
    const access = await inspect(request);
    if (access.error) return respond({ error: access.error }, access.status);
    const url = new URL(request.url);
    const player_id = /^\d{1,20}$/.test(url.searchParams.get('playerId') || '') ? url.searchParams.get('playerId') : '';
    await record(request, access.ip, (url.searchParams.get('name') || '').slice(0, 24), player_id);
    const now = Date.now();
    const [, ids] = await redis([['ZREMRANGEBYSCORE', 'orbit:secure:index', '-inf', now - retention * 1000], ['ZREVRANGEBYSCORE', 'orbit:secure:index', '+inf', now - retention * 1000, 'LIMIT', 0, 100]]);
    if (!ids.length) return respond({ messages: [] });
    const [values] = await redis([['MGET', ...ids.map((id) => `orbit:secure:message:${id}`)]]);
    return respond({ messages: values.filter(Boolean).map(decrypt).filter((message) => Date.parse(message.createdAt) > Date.now() - retention * 1000).reverse() });
  } catch {
    return respond({ error: 'Чат пока недоступен.' }, 503);
  }
}

export async function POST(request) {
  try {
    const access = await inspect(request);
    if (access.error) return respond({ error: access.error }, access.status);
    if (Number(request.headers.get('content-length')) > 4096) return respond({ error: 'Сообщение слишком большое.' }, 413);
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 4096) return respond({ error: 'Сообщение слишком большое.' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return respond({ error: 'Некорректный JSON.' }, 400); }
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 24) : '';
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!name || !text || text.length > 500) return respond({ error: 'Укажите имя и сообщение до 500 символов.' }, 400);
    const player_id = /^\d{1,20}$/.test(String(body.playerId || '')) ? String(body.playerId) : '';
    const now = Date.now();
    const message = { id: crypto.randomUUID(), name, text, createdAt: new Date(now).toISOString() };
    await record(request, access.ip, name, player_id);
    await redis([
      ['SET', `orbit:secure:message:${message.id}`, encrypt(message), 'EXAT', Math.floor(now / 1000) + retention],
      ['ZADD', 'orbit:secure:index', now, message.id],
      ['ZREMRANGEBYSCORE', 'orbit:secure:index', '-inf', now - retention * 1000],
      ['EXPIRE', 'orbit:secure:index', retention],
    ]);
    return respond({ message }, 201);
  } catch {
    return respond({ error: 'Не удалось отправить сообщение.' }, 503);
  }
}
