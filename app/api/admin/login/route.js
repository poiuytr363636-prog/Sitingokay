import { NextResponse } from 'next/server';
import { helperByKey } from '../../../../lib/helpers';
import { clientIp, configured, createSession, ipKey, matches, redis } from '../../../../lib/security';

function signedIn(helper) {
  const options = { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 8 * 60 * 60 };
  const response = NextResponse.json({ ok: true });
  response.cookies.set('orbit_admin', createSession(helper), options);
  response.cookies.set('orbit_space', '', { path: '/', maxAge: 0 });
  return response;
}

export async function POST(request) {
  if (!configured()) return NextResponse.json({ error: 'Администратор и хранилище не настроены.' }, { status: 503 });
  const ip = clientIp(request);
  if (!ip) return NextResponse.json({ error: 'Не удалось проверить подключение.' }, { status: 503 });
  try {
    const attempts = await redis([['INCR', `orbit:login:${ipKey(ip)}`], ['EXPIRE', `orbit:login:${ipKey(ip)}`, 900, 'NX']]);
    if (attempts[0] > 10) return NextResponse.json({ error: 'Слишком много попыток. Повторите через 15 минут.' }, { status: 429 });
    const raw = await request.text();
    if (raw.length > 1024) return NextResponse.json({ error: 'Неверные данные.' }, { status: 400 });
    const body = JSON.parse(raw);
    if (typeof body.username !== 'string' || typeof body.password !== 'string')
      return NextResponse.json({ error: 'Неверный логин или пароль.' }, { status: 401 });
    if (body.password.startsWith('orbit-helper-')) {
      const helper = await helperByKey(body.password.trim());
      return helper ? signedIn(helper) : NextResponse.json({ error: 'Ключ помощника неверный.' }, { status: 401 });
    }
    const valid_username = matches(body.username, process.env.ADMIN_USERNAME);
    const valid_password = matches(body.password, process.env.ADMIN_PASSWORD);
    if (!valid_username || !valid_password)
      return NextResponse.json({ error: 'Неверный логин или пароль.' }, { status: 401 });
    return signedIn();
  } catch {
    return NextResponse.json({ error: 'Не удалось выполнить вход.' }, { status: 503 });
  }
}
