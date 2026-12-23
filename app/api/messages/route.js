import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const retention_seconds = 3 * 24 * 60 * 60;
const message_limit = 100;
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' };

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers });
}

async function redis(commands) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token)
    throw new Error('Хранилище не подключено');

  const response = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    cache: 'no-store',
  });
  const data = await response.json();

  if (!response.ok || !Array.isArray(data) || data.some((item) => item.error))
    throw new Error('Ошибка хранилища');

  return data.map((item) => item.result);
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers });
}

export async function GET() {
  try {
    const now = Date.now();
    const results = await redis([
      ['DEL', 'orbit:messages'],
      ['ZREMRANGEBYSCORE', 'orbit:message_index', '-inf', now - retention_seconds * 1000],
      ['ZREVRANGEBYSCORE', 'orbit:message_index', '+inf', now - retention_seconds * 1000, 'LIMIT', 0, message_limit],
    ]);
    const identifiers = results[2];

    if (!identifiers.length)
      return respond({ messages: [] });

    const values = await redis([['MGET', ...identifiers.map((id) => `orbit:message:${id}`)]]);
    const messages = values[0].filter(Boolean).map((item) => typeof item === 'string' ? JSON.parse(item) : item).filter((message) => Date.parse(message.createdAt) > Date.now() - retention_seconds * 1000).reverse();
    return respond({ messages });
  } catch {
    return respond({ error: 'Чат пока недоступен. Подключите хранилище в настройках проекта.' }, 503);
  }
}

export async function POST(request) {
  try {
    if (Number(request.headers.get('content-length')) > 4096)
      return respond({ error: 'Сообщение слишком большое.' }, 413);

    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 4096)
      return respond({ error: 'Сообщение слишком большое.' }, 413);

    let body;
    try { body = JSON.parse(raw); } catch { return respond({ error: 'Некорректный JSON.' }, 400); }
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 24) : '';
    const text = typeof body?.text === 'string' ? body.text.trim() : '';

    if (!name || !text || text.length > 500)
      return respond({ error: 'Укажите имя и сообщение до 500 символов.' }, 400);

    const now = Date.now();
    const message = { id: crypto.randomUUID(), name, text, createdAt: new Date(now).toISOString() };
    await redis([
      ['DEL', 'orbit:messages'],
      ['SET', `orbit:message:${message.id}`, JSON.stringify(message), 'EXAT', Math.floor(now / 1000) + retention_seconds],
      ['ZADD', 'orbit:message_index', now, message.id],
      ['ZREMRANGEBYSCORE', 'orbit:message_index', '-inf', now - retention_seconds * 1000],
      ['EXPIRE', 'orbit:message_index', retention_seconds],
    ]);
    return respond({ message }, 201);
  } catch {
    return respond({ error: 'Не удалось отправить сообщение.' }, 503);
  }
}
