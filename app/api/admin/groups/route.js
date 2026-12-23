import { NextResponse } from 'next/server';
import { deleteGroup, listGroups, removeMember } from '../../../../lib/chat/groups';
import { findGroup } from '../../../../lib/chat/rooms';
import { authenticated, sameOrigin } from '../../../../lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request) {
  if (!authenticated(request)) return respond({ error: 'Нет доступа.' }, 401);
  try {
    return respond({ groups: await listGroups() });
  } catch {
    return respond({ error: 'Не удалось загрузить группы.' }, 503);
  }
}

export async function DELETE(request) {
  if (!authenticated(request)) return respond({ error: 'Нет доступа.' }, 401);
  if (!sameOrigin(request)) return respond({ error: 'Недопустимый источник.' }, 403);
  try {
    const { id, uid } = await request.json();
    if (!/^[0-9a-f]{12}$/.test(id) || (uid !== undefined && !Number.isSafeInteger(uid))) return respond({ error: 'Неверный запрос.' }, 400);
    const group = await findGroup(id);
    if (!group) return respond({ error: 'Группа не найдена.' }, 404);
    await (uid === undefined ? deleteGroup(group) : removeMember(group, uid));
    return respond({ ok: true });
  } catch {
    return respond({ error: 'Не удалось выполнить действие.' }, 503);
  }
}
