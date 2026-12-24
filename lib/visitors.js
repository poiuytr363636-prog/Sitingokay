import { ChatError, command } from './chat/store';
import { clientIp, encrypt, ipKey, retention } from './security';

export async function admit(request) {
  const ip = clientIp(request);
  if (!ip) throw new ChatError('Не удалось проверить подключение.', 503);
  const key = ipKey(ip);
  const rate = `orbit:rate:${key}:${Math.floor(Date.now() / 60000)}`;
  if (await command('GET', `orbit:ban:${key}`)) throw new ChatError('Доступ заблокирован.', 403);
  const count = await command('INCR', rate);
  if (count === 1) await command('EXPIRE', rate, 120);
  if (count > 300) throw new ChatError('Слишком много запросов.', 429);
  return ip;
}

export async function recordVisitor(request, ip, user, shielded = false) {
  const id = ipKey(`${ip}:${user.uid}`);
  if (!(await command('SET', `orbit:recorded:${id}`, 1, 'NX', 'EX', 60))) return;
  const now = Date.now();
  const country = (request.headers.get('x-vercel-ip-country') || '').slice(0, 8);
  const visitor = { ip, name: user.display, playerId: String(user.uid), country, device: (request.headers.get('user-agent') || '').slice(0, 200), shield: shielded, seenAt: new Date(now).toISOString() };
  await command('SET', `orbit:visitor:${id}`, encrypt(visitor, `orbit:visitor:${id}`), 'EX', retention);
  await command('ZADD', 'orbit:visitors:index', now, id);
  await command('ZREMRANGEBYSCORE', 'orbit:visitors:index', '-inf', now - retention * 1000);
  await command('EXPIRE', 'orbit:visitors:index', retention);
}
