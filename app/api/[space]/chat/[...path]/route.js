import { NextResponse } from 'next/server';
import { handle } from '../../../../../lib/chat/handler';
import { findHelper } from '../../../../../lib/helpers';
import { runIn } from '../../../../../lib/space';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

async function scoped(request, context) {
  const { space, path } = await context.params;
  try {
    if (!(await findHelper(space))) return NextResponse.json({ ok: false, error: 'Такого чата нет.' }, { status: 404 });
  } catch {
    return NextResponse.json({ ok: false, error: 'Чат пока недоступен.' }, { status: 503 });
  }
  return runIn(space, () => handle(request, { params: { path } }));
}

export { scoped as GET, scoped as POST };
