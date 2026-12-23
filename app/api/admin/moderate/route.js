import { NextResponse } from 'next/server';
import { isAdmin } from '../../../../lib/chat/access';
import { listSanctions, pardon, punish, purge, sanctions } from '../../../../lib/chat/moderation';
import { authenticated, sameOrigin } from '../../../../lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request) {
  if (!authenticated(request)) return respond({ error: 'Нет доступа.' }, 401);
  const uid = Number(new URL(request.url).searchParams.get('uid'));
  try {
    return respond(uid ? await sanctions(uid) : { sanctions: await listSanctions() });
  } catch {
    return respond({ error: 'Не удалось загрузить наказания.' }, 503);
  }
}

export async function POST(request) {
  if (!authenticated(request)) return respond({ error: 'Нет доступа.' }, 401);
  if (!sameOrigin(request)) return respond({ error: 'Недопустимый источник.' }, 403);
  try {
    const { uid, action, type, hours = 0 } = await request.json();
    if (!Number.isSafeInteger(uid) || uid <= 0) return respond({ error: 'Неверный игрок.' }, 400);
    if (action === 'purge') return respond({ removed: await purge(uid) });
    if (!['punish', 'pardon'].includes(action) || !['mute', 'ban'].includes(type) || !Number.isInteger(hours) || hours < 0 || hours > 8760) return respond({ error: 'Неверный запрос.' }, 400);
    if (action === 'punish' && await isAdmin(uid)) return respond({ error: 'Это администратор, наказать его нельзя.' }, 403);
    await (action === 'punish' ? punish(uid, type, hours) : pardon(uid, type));
    return respond(await sanctions(uid));
  } catch {
    return respond({ error: 'Не удалось выполнить действие.' }, 503);
  }
}
