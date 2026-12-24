import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32(bytes) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

function unbase32(text) {
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const character of text.toUpperCase().replace(/=+$/, '')) {
    const index = alphabet.indexOf(character);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateSecret() {
  return base32(randomBytes(20));
}

export function code(secret, step = 30, offset = 0) {
  const counter = Math.floor(Date.now() / 1000 / step) + offset;
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const digest = createHmac('sha1', unbase32(secret)).update(buffer).digest();
  const start = digest[digest.length - 1] & 15;
  const number = ((digest[start] & 127) << 24) | (digest[start + 1] << 16) | (digest[start + 2] << 8) | digest[start + 3];
  return String(number % 1000000).padStart(6, '0');
}

export function check(secret, value) {
  const candidate = String(value || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(candidate) || !secret) return false;
  for (const offset of [0, -1, 1]) {
    const expected = Buffer.from(code(secret, 30, offset));
    if (timingSafeEqual(Buffer.from(candidate), expected)) return true;
  }
  return false;
}

export function link(secret) {
  const label = encodeURIComponent(`Orbit:${process.env.ADMIN_USERNAME || 'admin'}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=Orbit&algorithm=SHA1&digits=6&period=30`;
}
