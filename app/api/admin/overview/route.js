import { NextResponse } from 'next/server';
import { keysRequired } from '../../../../lib/chat/access';
import { dailyStats } from '../../../../lib/chat/stats';
import { onlineUids } from '../../../../lib/chat/users';
import { authenticated, redis } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  try {
    const [[messages, photos, players, holders], online, stats] = await Promise.all([
      redis([['ZCARD', 'orbit:messages'], ['ZCARD', 'orbit:images'], ['HLEN', 'orbit:users'], ['SCARD', 'orbit:keyholders']]),
      onlineUids(),
      dailyStats(),
    ]);
    return NextResponse.json({ messages, photos, players, holders, online: online.length, keys_enabled: keysRequired(), ...stats }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'База недоступна. Проверьте Upstash.' }, { status: 503 });
  }
}
