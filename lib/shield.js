import { createCipheriv, createDecipheriv, createHash, createHmac, timingSafeEqual } from 'node:crypto';

const tolerance = 120;
const labels = { query: 'orbit-v2-query', body: 'orbit-v2-body', mac: 'orbit-v2-mac', response: 'orbit-v2-response' };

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

// Вторая версия: из секрета сессии выводится корневой ключ, а из него четыре
// независимых ключа — на запрос, тело, подпись и ответ. Так один ключ никогда
// не используется дважды в разных ролях.
export function shieldKeys(secret) {
  const root = derive(secret, 'orbit-v2-root');
  const keys = {};
  for (const [name, label] of Object.entries(labels)) keys[name] = createHmac('sha256', root).update(label).digest();
  return keys;
}

export function signature(secret, method, path, time, nonce, body) {
  const hash = createHash('sha256').update(body || '').digest('hex');
  return createHmac('sha256', signatureKey(secret)).update(`${method}\n${path}\n${time}\n${nonce}\n${hash}`).digest('hex');
}

function fresh(request) {
  const nonceText = request.headers.get('x-aether-nonce') || '';
  const time = Number(request.headers.get('x-aether-time'));
  const nonce = Buffer.from(nonceText, 'base64url');
  if (nonce.length !== 12) return { error: 'Запрос без защиты Orbit. Обновите скрипт.', status: 400 };
  if (!Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > tolerance) return { error: 'Часы устройства сбиты, проверьте время.', status: 400 };
  return { nonce, nonceText, time };
}

function same(left, right) {
  const expected = Buffer.from(left, 'hex');
  const received = Buffer.from(right, 'hex');
  return expected.length === received.length && expected.length > 0 && timingSafeEqual(expected, received);
}

// Старый формат: подпись считается по открытому телу запроса.
export function readEnvelope(request, path, secret, raw) {
  const envelope = fresh(request);
  if (envelope.error) return envelope;
  const mac = request.headers.get('x-aether-mac') || '';
  if (!/^[0-9a-f]{64}$/.test(mac)) return { error: 'Запрос без защиты Orbit. Обновите скрипт.', status: 400 };
  const expected = signature(secret, request.method, path, String(request.headers.get('x-aether-time')), envelope.nonceText, raw);
  if (!same(expected, mac)) return { error: 'Подпись запроса не совпала.', status: 401 };
  return envelope;
}

// Новый формат: подпись считается по зашифрованным строке запроса и телу,
// поэтому ни адрес запроса, ни его содержимое в пути не видны.
export function readEnvelopeV2(request, path, keys, sealedQuery, sealedBody) {
  const envelope = fresh(request);
  if (envelope.error) return envelope;
  const mac = request.headers.get('x-aether-mac') || '';
  if (!/^[0-9a-f]{64}$/.test(mac) || !sealedQuery) return { error: 'Запрос без защиты Orbit. Обновите скрипт.', status: 400 };
  const hash = createHash('sha256').update(`${sealedQuery}|${sealedBody || ''}`).digest('hex');
  const expected = createHmac('sha256', keys.mac).update(`${request.method}\n${path}\n${request.headers.get('x-aether-time')}\n${envelope.nonceText}\n${hash}`).digest('hex');
  if (!same(expected, mac)) return { error: 'Подпись запроса не совпала.', status: 401 };
  return envelope;
}

function open(keys, name, counter, text, nonce) {
  const data = Buffer.from(typeof text === 'string' ? text : '', 'base64url');
  const counterBlock = Buffer.alloc(4);
  counterBlock.writeUInt32LE(counter);
  const decipher = createDecipheriv('chacha20', keys[name], Buffer.concat([counterBlock, nonce]));
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function openQueryV2(keys, text, nonce) {
  return open(keys, 'query', 0, text, nonce);
}

export function openBodyV2(keys, text, nonce) {
  return open(keys, 'body', 1, text, nonce);
}

function responseNonce(keys, nonceText) {
  return createHash('sha256').update(Buffer.concat([keys.response, Buffer.from(`\n${nonceText}`)])).digest().subarray(0, 12);
}

// Ответ тоже шифруется: без ключа сессии из перехваченного трафика нельзя
// прочитать ни сообщения, ни список игроков.
export function sealResponse(keys, nonceText, body) {
  const cipher = createCipheriv('chacha20', keys.response, Buffer.concat([Buffer.alloc(4), responseNonce(keys, nonceText)]));
  return Buffer.concat([cipher.update(body, 'utf8'), cipher.final()]).toString('base64url');
}

export function openResponse(keys, nonceText, text) {
  return open(keys, 'response', 0, text, responseNonce(keys, nonceText));
}

export function openBody(secret, raw, nonce) {
  const wrapper = JSON.parse(raw || '{}');
  const data = Buffer.from(typeof wrapper.e === 'string' ? wrapper.e : '', 'base64url');
  const decipher = createDecipheriv('chacha20', encryptionKey(secret), Buffer.concat([Buffer.alloc(4), nonce]));
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
