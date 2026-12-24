import { decrypt, encrypt, redis } from './security';

const key = 'orbit:audit';
const limit = 200;

export async function record(event) {
  const entry = { at: new Date().toISOString(), ...event };
  await redis([
    ['LPUSH', key, encrypt(entry, key)],
    ['LTRIM', key, 0, limit - 1],
    ['EXPIRE', key, 30 * 24 * 60 * 60],
  ]);
}

export async function entries() {
  const [values] = await redis([['LRANGE', key, 0, limit - 1]]);
  return (values || [])
    .map((value) => {
      try {
        return decrypt(value, key);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}
