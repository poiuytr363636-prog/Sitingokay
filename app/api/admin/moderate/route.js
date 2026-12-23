import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { public_rooms } from '../../../../lib/chat/rooms';
import { isAdmin } from '../../../../lib/chat/access';
import { listSanctions, pardon, punish, purge, sanctions } from '../../../../lib/chat/moderation';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function get(request, session) {
  const uid = Number(new URL(request.url).searchParams.get('uid'));
  try {
    return respond(uid ? await sanctions(uid) : { sanctions: await listSanctions() });
  } catch {
    return respond({ error: 'Не удалось загрузить наказания.' }, 503);
  }
}

async function post(request, session) {
  try {
    const { uid, action, type, minutes = 0 } = await request.json();
    if (!Number.isSafeInteger(uid) || uid <= 0) return respond({ error: 'Неверный игрок.' }, 400);
    if (action === 'purge') return respond({ removed: await purge(uid, session.helper ? public_rooms : null) });
    if (!['punish', 'pardon'].includes(action) || !['mute', 'ban'].includes(type) || !Number.isInteger(minutes) || minutes < 0 || minutes > 525600) return respond({ error: 'Неверный запрос.' }, 400);
    if (action === 'punish' && await isAdmin(uid)) return respond({ error: 'Это администратор, наказать его нельзя.' }, 403);
    await (action === 'punish' ? punish(uid, type, minutes * 60, 'seconds') : pardon(uid, type));
    return respond(await sanctions(uid));
  } catch {
    return respond({ error: 'Не удалось выполнить действие.' }, 503);
  }
}

export const GET = guard(get);
export const POST = guard(post);
