import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { history, remove, send } from '../../../../lib/chat/messages';
import { public_rooms } from '../../../../lib/chat/rooms';
import { ChatError } from '../../../../lib/chat/store';
import { clean } from '../../../../lib/chat/users';

export const dynamic = 'force-dynamic';

const hidden = (session, room) => session.helper && !Object.hasOwn(public_rooms, room);

function validRoom(room) {
  return typeof room === 'string' && /^(global|russian|english|dm:\d{1,16}\|\d{1,16}|grp:[0-9a-f]{12})$/.test(room);
}

async function get(request, session) {
  const query = new URL(request.url).searchParams;
  const room = query.get('room');
  const limit = Math.min(5000, Math.max(1, Math.floor(Number(query.get('limit'))) || 300));
  if (!validRoom(room) || hidden(session, room)) return NextResponse.json({ error: 'Неверная комната.' }, { status: 400 });
  try {
    const { messages } = await history(room, -1, limit);
    return NextResponse.json({ messages, more: messages.length === limit && limit < 5000 }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить сообщения.' }, { status: 503 });
  }
}

async function destroy(request, session) {
  try {
    const { room, id } = await request.json();
    if (!validRoom(room) || hidden(session, room) || !Number.isSafeInteger(id)) return NextResponse.json({ error: 'Неверный запрос.' }, { status: 400 });
    await remove(room, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ChatError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Не удалось удалить сообщение.' }, { status: 503 });
  }
}

async function post(request, session) {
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

export const GET = guard(get);
export const DELETE = guard(destroy);
export const POST = guard(post);
