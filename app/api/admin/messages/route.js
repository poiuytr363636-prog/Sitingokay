import { NextResponse } from 'next/server';
import { history, remove, send } from '../../../../lib/chat/messages';
import { public_rooms } from '../../../../lib/chat/rooms';
import { ChatError } from '../../../../lib/chat/store';
import { clean } from '../../../../lib/chat/users';
import { authenticated, sameOrigin } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

function validRoom(room) {
  return typeof room === 'string' && /^(global|russian|english|dm:\d{1,16}\|\d{1,16}|grp:[0-9a-f]{12})$/.test(room);
}

export async function GET(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  const room = new URL(request.url).searchParams.get('room');
  if (!validRoom(room)) return NextResponse.json({ error: 'Неверная комната.' }, { status: 400 });
  try {
    const { messages } = await history(room, -1, 1000);
    return NextResponse.json({ messages }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить сообщения.' }, { status: 503 });
  }
}

export async function DELETE(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недопустимый источник.' }, { status: 403 });
  try {
    const { room, id } = await request.json();
    if (!validRoom(room) || !Number.isSafeInteger(id)) return NextResponse.json({ error: 'Неверный запрос.' }, { status: 400 });
    await remove(room, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ChatError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Не удалось удалить сообщение.' }, { status: 503 });
  }
}

export async function POST(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недопустимый источник.' }, { status: 403 });
  try {
    const body = await request.json();
    if (!Object.hasOwn(public_rooms, body.room)) return NextResponse.json({ error: 'Писать можно только в общие каналы.' }, { status: 400 });
    await send({ room: body.room, kind: 'global' }, { uid: 0, name: 'admin', display: 'Администратор', admin: true }, { text: clean(body.text, 500) });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof ChatError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Не удалось отправить сообщение.' }, { status: 503 });
  }
}
