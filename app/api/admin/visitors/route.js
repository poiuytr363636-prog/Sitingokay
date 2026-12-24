import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { unseal } from '../../../../lib/chat/store';
import { onlineUids } from '../../../../lib/chat/users';
import { ipKey, redis, retention } from '../../../../lib/security';

async function get(request, session) {
  try {
    const now = Date.now();
    const [removed, ids] = await redis([['ZREMRANGEBYSCORE', 'orbit:visitors:index', '-inf', now - retention * 1000], ['ZREVRANGEBYSCORE', 'orbit:visitors:index', '+inf', now - retention * 1000, 'LIMIT', 0, 100]]);
    if (!ids.length) return NextResponse.json({ visitors: [] });
    const [values] = await redis([['MGET', ...ids.map((id) => `orbit:visitor:${id}`)]]);
    const entries = values.map((value, index) => unseal(value, `orbit:visitor:${ids[index]}`)).filter(Boolean);
    if (!entries.length) return NextResponse.json({ visitors: [] });
    const [[bans], online, [tampered]] = await Promise.all([
      redis([['MGET', ...entries.map((entry) => `orbit:ban:${ipKey(entry.ip)}`)]]),
      onlineUids(),
      redis([['MGET', ...entries.map((entry) => `orbit:tamper:${entry.playerId}`)]]),
    ]);
    const present = new Set(online);
    const visitors = entries.map((entry, index) => ({
      ...entry,
      banned: Boolean(bans[index]),
      online: present.has(Number(entry.playerId)),
      tamper: unseal(tampered[index], `orbit:tamper:${entry.playerId}`),
    }));
    return NextResponse.json({ visitors }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить журнал.' }, { status: 503 });
  }
}

export const GET = guard(get);
