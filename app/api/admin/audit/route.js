import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { entries } from '../../../../lib/audit';

export const dynamic = 'force-dynamic';

async function get() {
  try {
    return NextResponse.json({ entries: await entries() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить журнал.' }, { status: 503 });
  }
}

export const GET = guard(get, { owner: true });
