import { NextResponse } from 'next/server';
import { unseal } from '../../../../lib/chat/store';
import { onlineUids } from '../../../../lib/chat/users';
import { authenticated, ipKey, redis, retention } from '../../../../lib/security';

export async function GET(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  try {
    const now = Date.now();
    const [removed, ids] = await redis([['ZREMRANGEBYSCORE', 'orbit:visitors:index', '-inf', now - retention * 1000], ['ZREVRANGEBYSCORE', 'orbit:visitors:index', '+inf', now - retention * 1000, 'LIMIT', 0, 100]]);
    if (!ids.length) return NextResponse.json({ visitors: [] });
    const [values] = await redis([['MGET', ...ids.map((id) => `orbit:visitor:${id}`)]]);
    const entries = values.map((value, index) => unseal(value, `orbit:visitor:${ids[index]}`)).filter(Boolean);
    if (!entries.length) return NextResponse.json({ visitors: [] });
    const [[bans], online] = await Promise.all([redis([['MGET', ...entries.map((entry) => `orbit:ban:${ipKey(entry.ip)}`)]]), onlineUids()]);
    const present = new Set(online);
    const visitors = entries.map((entry, index) => ({ ...entry, banned: Boolean(bans[index]), online: present.has(Number(entry.playerId)) }));
    return NextResponse.json({ visitors }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить журнал.' }, { status: 503 });
  }
}
