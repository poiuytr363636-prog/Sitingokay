import { NextResponse } from 'next/server';
import { authenticated, decrypt, redis, retention } from '../../../../lib/security';

export async function GET(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  try {
    const now = Date.now();
    const [removed, ids] = await redis([['ZREMRANGEBYSCORE', 'orbit:visitors:index', '-inf', now - retention * 1000], ['ZREVRANGEBYSCORE', 'orbit:visitors:index', '+inf', now - retention * 1000, 'LIMIT', 0, 100]]);
    if (!ids.length) return NextResponse.json({ visitors: [] });
    const [values] = await redis([['MGET', ...ids.map((id) => `orbit:visitor:${id}`)]]);
    return NextResponse.json({ visitors: values.filter(Boolean).map(decrypt) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить журнал.' }, { status: 503 });
  }
}
