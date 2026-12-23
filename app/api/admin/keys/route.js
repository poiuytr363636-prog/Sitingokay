import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { createTemporaryKey, extendKey, issueKey, keysRequired, listKeys, revokeKey } from '../../../../lib/chat/access';
import { ChatError } from '../../../../lib/chat/store';
import { clean, findUsers } from '../../../../lib/chat/users';

export const dynamic = 'force-dynamic';

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function get(request, session) {
  try {
    const keys = await listKeys();
    const linked = keys.filter((entry) => entry.uid);
    const users = await findUsers(linked.map((entry) => entry.uid));
    linked.forEach((entry, index) => { entry.name = users[index].display === String(entry.uid) ? entry.name : users[index].display; });
    return respond({ keys: keys.sort((left, right) => right.expires_in - left.expires_in), enabled: keysRequired(), temporary: Boolean(session.space) });
  } catch {
    return respond({ error: 'Не удалось загрузить ключи.' }, 503);
  }
}

const lifetimes = [1, 24, 168, 720];

async function post(request, session) {
  try {
    const { discord, action, label, hours } = await request.json();
    const temporary = Boolean(session.space);
    if (['create', 'extend'].includes(action) && temporary) {
      if (!lifetimes.includes(hours)) return respond({ error: 'Неверный срок.' }, 400);
      if (action === 'create') return respond(await createTemporaryKey(clean(label, 32), hours * 3600));
    }
    const identity = temporary ? /^k[0-9a-f]{12}$/ : /^\d{15,22}$/;
    if (!identity.test(discord)) return respond({ error: 'Неверный запрос.' }, 400);
    if (action === 'extend' && temporary) {
      await extendKey(discord, hours * 3600);
    } else if (action === 'create') {
      if (!keysRequired()) return respond({ error: 'Ключи выключены: добавьте BOT_SECRET в Vercel.' }, 503);
      return respond(await issueKey(discord));
    } else if (action === 'revoke' || action === 'reset') {
      await revokeKey(discord, action === 'reset');
    } else return respond({ error: 'Неверный запрос.' }, 400);
    return respond({ ok: true });
  } catch (error) {
    return respond({ error: error instanceof ChatError ? error.message : 'Не удалось изменить ключ.' }, error.status || 503);
  }
}

export const GET = guard(get);
export const POST = guard(post);
