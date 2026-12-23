import { NextResponse } from 'next/server';
import { issueKey, keyStatus, keysRequired, revokeKey } from '../../../../lib/chat/access';
import { configured, matches } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

const actions = {
  issue: (discord) => issueKey(discord),
  status: (discord) => keyStatus(discord),
  revoke: (discord) => revokeKey(discord, false),
  reset: (discord) => revokeKey(discord, true),
};

function respond(body, status = 200) {
  return NextResponse.json({ ok: status === 200, ...body }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  if (!configured() || !keysRequired()) return respond({ error: 'BOT_SECRET не настроен.' }, 503);
  if (!matches(request.headers.get('authorization') || '', `Bearer ${process.env.BOT_SECRET}`)) return respond({ error: 'Нет доступа.' }, 401);
  try {
    const raw = await request.text();
    if (raw.length > 1024) return respond({ error: 'Неверный запрос.' }, 400);
    const body = JSON.parse(raw);
    if (!/^\d{15,22}$/.test(body.discord_id) || !Object.hasOwn(actions, body.action)) return respond({ error: 'Неверный запрос.' }, 400);
    return respond(await actions[body.action](body.discord_id));
  } catch (error) {
    console.error(error);
    return respond({ error: 'Не удалось обработать ключ.' }, 503);
  }
}
