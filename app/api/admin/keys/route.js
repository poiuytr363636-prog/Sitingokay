import { NextResponse } from 'next/server';
import { issueKey, keysRequired, listKeys, revokeKey } from '../../../../lib/chat/access';
import { findUsers } from '../../../../lib/chat/users';
import { authenticated, sameOrigin } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request) {
  if (!authenticated(request)) return respond({ error: 'Нет доступа.' }, 401);
  try {
    const keys = await listKeys();
    const linked = keys.filter((entry) => entry.uid);
    const users = await findUsers(linked.map((entry) => entry.uid));
    linked.forEach((entry, index) => { entry.name = users[index].display; });
    return respond({ keys: keys.sort((left, right) => right.expires_in - left.expires_in), enabled: keysRequired() });
  } catch {
    return respond({ error: 'Не удалось загрузить ключи.' }, 503);
  }
}

export async function POST(request) {
  if (!authenticated(request)) return respond({ error: 'Нет доступа.' }, 401);
  if (!sameOrigin(request)) return respond({ error: 'Недопустимый источник.' }, 403);
  try {
    const { discord, action } = await request.json();
    if (!/^\d{15,22}$/.test(discord) || !['create', 'revoke', 'reset'].includes(action)) return respond({ error: 'Неверный запрос.' }, 400);
    if (action === 'create') {
      if (!keysRequired()) return respond({ error: 'Ключи выключены: добавьте BOT_SECRET в Vercel.' }, 503);
      return respond(await issueKey(discord));
    }
    await revokeKey(discord, action === 'reset');
    return respond({ ok: true });
  } catch {
    return respond({ error: 'Не удалось изменить ключ.' }, 503);
  }
}
