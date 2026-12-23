import { NextResponse } from 'next/server';
import { history, send } from '../../../lib/chat/messages';
import { ChatError } from '../../../lib/chat/store';
import { clean } from '../../../lib/chat/users';
import { authenticated, sameOrigin } from '../../../lib/security';

export const dynamic = 'force-dynamic';

function present(message) {
  return { id: message.id, name: message.display, text: message.text, image: message.image?.id, createdAt: new Date(message.ts).toISOString() };
}

export async function GET(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  try {
    const { messages } = await history('global', -1);
    return NextResponse.json({ messages: messages.map(present) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Чат пока недоступен.' }, { status: 503 });
  }
}

export async function POST(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недопустимый источник.' }, { status: 403 });
  try {
    const body = await request.json();
    const display = clean(body.name, 24) || 'Администратор';
    const text = clean(body.text, 500);
    const { message } = await send({ room: 'global', kind: 'global' }, { uid: 0, name: display, display: `[Админ] ${display}` }, { text });
    return NextResponse.json({ message: present(message) }, { status: 201 });
  } catch (error) {
    const status = error instanceof ChatError ? error.status : 503;
    return NextResponse.json({ error: error instanceof ChatError ? error.message : 'Не удалось отправить сообщение.' }, { status });
  }
}
