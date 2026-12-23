import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { keysRequired } from '../../../../lib/chat/access';
import { messagesPerUser, photosPerUser } from '../../../../lib/chat/limits';
import { dailyStats } from '../../../../lib/chat/stats';
import { onlineUids } from '../../../../lib/chat/users';
import { redis } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

async function get(request, session) {
  try {
    const [[messages, photos, players, holders], online, stats] = await Promise.all([
      redis([['ZCARD', 'orbit:messages'], ['ZCARD', 'orbit:images'], ['HLEN', 'orbit:users'], ['SCARD', 'orbit:keyholders']]),
      onlineUids(),
      dailyStats(),
    ]);
    return NextResponse.json({ messages, photos, players, holders, limits: { messages: messagesPerUser * players, photos: photosPerUser * players }, online: online.length, keys_enabled: keysRequired(), space: session.space, ...stats }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'База недоступна. Проверьте Upstash.' }, { status: 503 });
  }
}

export const GET = guard(get);
