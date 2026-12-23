import { NextResponse } from 'next/server';
import { unseal } from '../../../../lib/chat/store';
import { authenticated, redis, retention } from '../../../../lib/security';

export async function GET(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  try {
    const now = Date.now();
    const [removed, ids] = await redis([['ZREMRANGEBYSCORE', 'orbit:visitors:index', '-inf', now - retention * 1000], ['ZREVRANGEBYSCORE', 'orbit:visitors:index', '+inf', now - retention * 1000, 'LIMIT', 0, 100]]);
    if (!ids.length) return NextResponse.json({ visitors: [] });
    const [values] = await redis([['MGET', ...ids.map((id) => `orbit:visitor:${id}`)]]);
    return NextResponse.json({ visitors: values.map((value, index) => unseal(value, `orbit:visitor:${ids[index]}`)).filter(Boolean) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить журнал.' }, { status: 503 });
  }
}
