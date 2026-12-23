import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { deleteGroup, listGroups, removeMember } from '../../../../lib/chat/groups';
import { findGroup } from '../../../../lib/chat/rooms';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function get(request, session) {
  try {
    return respond({ groups: await listGroups() });
  } catch {
    return respond({ error: 'Не удалось загрузить группы.' }, 503);
  }
}

async function destroy(request, session) {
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

export const GET = guard(get, { owner: true });
export const DELETE = guard(destroy, { owner: true });
