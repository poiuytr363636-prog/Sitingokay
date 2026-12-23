import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { ipKey, redis, retention } from '../../../../lib/security';

async function post(request, session) {
  try {
    const raw = await request.text();
    if (raw.length > 1024) return NextResponse.json({ error: 'Неверный запрос.' }, { status: 400 });
    const body = JSON.parse(raw);
    if (typeof body.ip !== 'string' || body.ip.length > 64 || !['ban', 'unban'].includes(body.action)) return NextResponse.json({ error: 'Неверный запрос.' }, { status: 400 });
    const key = `orbit:ban:${ipKey(body.ip)}`;
    await redis([body.action === 'ban' ? ['SET', key, '1', 'EX', retention] : ['DEL', key]]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Не удалось изменить блокировку.' }, { status: 503 });
  }
}

export const POST = guard(post);
