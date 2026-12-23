import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';

export const retention = 3 * 24 * 60 * 60;

export function configured() {
  return Boolean(process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD?.length >= 16 && process.env.SESSION_SECRET?.length >= 32 && process.env.DATA_ENCRYPTION_KEY?.length >= 32 && process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export function digest(value) {
  return createHash('sha256').update(value).digest();
}

export function matches(left, right) {
  return timingSafeEqual(digest(left), digest(right));
}

export function createSession() {
  const expires = String(Date.now() + 8 * 60 * 60 * 1000);
  const signature = createHmac('sha256', process.env.SESSION_SECRET).update(expires).digest('hex');
  return `${expires}.${signature}`;
}

export function validSession(value) {
  if (!configured() || typeof value !== 'string') return false;
  const [expires, signature, extra] = value.split('.');
  if (extra || !expires || !signature || !/^\d+$/.test(expires) || Number(expires) <= Date.now()) return false;
  const expected = createHmac('sha256', process.env.SESSION_SECRET).update(expires).digest('hex');
  return matches(signature, expected);
}

function storageKey() {
  return Buffer.from(hkdfSync('sha512', process.env.DATA_ENCRYPTION_KEY, 'orbit', 'storage', 32));
}

export function seal(value) {
  return createHmac('sha512', process.env.DATA_ENCRYPTION_KEY).update(value).digest('hex');
}

export function encrypt(value, context) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', storageKey(), nonce);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64');
}

export function decrypt(value, context) {
  const data = Buffer.from(value, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', storageKey(), data.subarray(0, 12), { authTagLength: 16 });
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(data.subarray(12, 28));
  return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8'));
}

export async function redis(commands) {
  const response = await fetch(`${process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    cache: 'no-store',
  });
  const data = await response.json();
  if (!response.ok || !Array.isArray(data) || data.some((item) => item.error)) throw new Error('Storage unavailable');
  return data.map((item) => item.result);
}

export function clientIp(request) {
  if (!process.env.VERCEL) return null;
  const value = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim();
  return value && value.length <= 64 ? value : null;
}

export function ipKey(ip) {
  return createHmac('sha256', process.env.SESSION_SECRET).update(ip).digest('hex');
}

export function authenticated(request) {
  return validSession(request.cookies.get('orbit_admin')?.value);
}

export function sameOrigin(request) {
  return request.headers.get('origin') === new URL(request.url).origin;
}
