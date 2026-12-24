import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { state } from '../../../../lib/twofactor';
import { begin, confirm, disable } from '../../../../lib/twofactor';
import { link } from '../../../../lib/totp';

export const dynamic = 'force-dynamic';

async function get() {
  try {
    const current = await state();
    const secret = current.enabled ? '' : current.pending;
    return NextResponse.json({ enabled: current.enabled, secret, uri: secret ? link(secret) : '', at: current.at }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить настройки.' }, { status: 503 });
  }
}

async function post(request) {
  try {
    const body = await request.json();
    if (body.action === 'begin') return NextResponse.json(await begin());
    if (body.action === 'confirm') {
      const result = await confirm(body.code);
      return NextResponse.json(result, { status: result.ok ? 200 : 400 });
    }
    if (body.action === 'disable') {
      const result = await disable(body.code);
      return NextResponse.json(result, { status: result.ok ? 200 : 400 });
    }
    return NextResponse.json({ error: 'Неизвестное действие.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Не удалось сохранить.' }, { status: 503 });
  }
}

export const GET = guard(get, { owner: true });
export const POST = guard(post, { owner: true });
