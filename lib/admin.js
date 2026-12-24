import { NextResponse } from 'next/server';
import { record } from './audit';
import { findHelper } from './helpers';
import { clientIp, readSession, sameOrigin } from './security';
import { runIn } from './space';

export async function adminSession(token, selected) {
  const session = readSession(token);
  if (!session) return null;
  if (!session.space) {
    const viewed = selected && await findHelper(selected);
    return { space: viewed ? viewed.id : '', helper: false };
  }
  const helper = await findHelper(session.space);
  return helper?.version === session.version ? { space: helper.id, helper: true, name: helper.name } : null;
}

const refuse = (error, status) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

export function guard(handler, { owner = false } = {}) {
  return async (request) => {
    let session;
    try {
      session = await adminSession(request.cookies.get('orbit_admin')?.value, request.cookies.get('orbit_space')?.value);
    } catch {
      return refuse('База недоступна.', 503);
    }
    if (!session) return refuse('Нет доступа.', 401);
    if (owner && session.helper) return refuse('Это доступно только владельцу.', 403);
    if (request.method !== 'GET' && !sameOrigin(request)) return refuse('Недопустимый источник.', 403);
    if (request.method !== 'GET') {
      const path = new URL(request.url).pathname;
      try {
        await record({ who: session.helper ? `помощник ${session.name || session.space}` : 'владелец', space: session.space || '', action: `${request.method} ${path}`, ip: clientIp(request) || 'локально' });
      } catch {
        // журнал не должен мешать действию
      }
    }
    return runIn(session.space, () => handler(request, session));
  };
}
