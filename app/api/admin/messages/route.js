import { NextResponse } from 'next/server';
import { authenticated, redis } from '../../../../lib/security';

export async function DELETE(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  if (request.headers.get('origin') !== new URL(request.url).origin) return NextResponse.json({ error: 'Недопустимый источник.' }, { status: 403 });
  try {
    const raw = await request.text();
    if (raw.length > 256) return NextResponse.json({ error: 'Неверный запрос.' }, { status: 400 });
    const { id } = JSON.parse(raw);
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
      return NextResponse.json({ error: 'Неверный идентификатор.' }, { status: 400 });
    await redis([['DEL', `orbit:secure:message:${id}`], ['ZREM', 'orbit:secure:index', id]]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Не удалось удалить сообщение.' }, { status: 503 });
  }
}
