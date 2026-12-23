import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { createHelper, deleteHelper, listHelpers, renewHelper } from '../../../../lib/helpers';
import { clean } from '../../../../lib/chat/users';

export const dynamic = 'force-dynamic';

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export const GET = guard(async () => {
  const helpers = await listHelpers();
  return respond({ helpers: helpers.map(({ id, name, created }) => ({ id, name, created })) });
}, { owner: true });

export const POST = guard(async (request) => {
  try {
    const { action, id, name } = await request.json();
    if (action === 'create') {
      const label = clean(name, 32);
      return label ? respond(await createHelper(label)) : respond({ error: 'Введите имя помощника.' }, 400);
    }
    if (action === 'renew') {
      const renewed = await renewHelper(id);
      return renewed ? respond(renewed) : respond({ error: 'Помощник не найден.' }, 404);
    }
    if (action !== 'delete') return respond({ error: 'Неверный запрос.' }, 400);
    await deleteHelper(id);
    return respond({ ok: true });
  } catch {
    return respond({ error: 'Не удалось выполнить действие.' }, 503);
  }
}, { owner: true });
