import { createDecipheriv, createHash, createHmac, timingSafeEqual } from 'node:crypto';

const tolerance = 120;

export function shieldSecret(token) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  return parts.length === 2 && parts[1].length >= 32 ? parts[1] : null;
}

function derive(secret, label) {
  return createHmac('sha256', secret).update(label).digest();
}

export function encryptionKey(secret) {
  return derive(secret, 'orbit-shield-enc');
}

function signatureKey(secret) {
  return derive(secret, 'orbit-shield-mac');
}

export function signature(secret, method, path, time, nonce, body) {
  const hash = createHash('sha256').update(body || '').digest('hex');
  return createHmac('sha256', signatureKey(secret)).update(`${method}\n${path}\n${time}\n${nonce}\n${hash}`).digest('hex');
}

export function readEnvelope(request, path, secret, raw) {
  const nonceText = request.headers.get('x-aether-nonce') || '';
  const time = Number(request.headers.get('x-aether-time'));
  const mac = request.headers.get('x-aether-mac') || '';
  const nonce = Buffer.from(nonceText, 'base64url');
  if (nonce.length !== 12) return { error: 'Запрос без защиты Orbit. Обновите скрипт.', status: 400 };
  if (!Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > tolerance) return { error: 'Часы устройства сбиты, проверьте время.', status: 400 };
  if (!/^[0-9a-f]{64}$/.test(mac)) return { error: 'Запрос без защиты Orbit. Обновите скрипт.', status: 400 };
  const expected = Buffer.from(signature(secret, request.method, path, String(request.headers.get('x-aether-time')), nonceText, raw), 'hex');
  if (!timingSafeEqual(expected, Buffer.from(mac, 'hex'))) return { error: 'Подпись запроса не совпала.', status: 401 };
  return { nonce, nonceText };
}

export function openBody(secret, raw, nonce) {
  const wrapper = JSON.parse(raw || '{}');
  const data = Buffer.from(typeof wrapper.e === 'string' ? wrapper.e : '', 'base64url');
  const decipher = createDecipheriv('chacha20', encryptionKey(secret), Buffer.concat([Buffer.alloc(4), nonce]));
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
