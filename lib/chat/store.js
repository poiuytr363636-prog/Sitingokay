import { decrypt, encrypt, redis } from '../security';

export const retention = 30 * 24 * 60 * 60;

export class ChatError extends Error {
  constructor(message, status = 400, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function command(...parts) {
  const [result] = await redis([parts]);
  return result;
}

export function unseal(value, context) {
  if (!value) return null;
  try {
    return decrypt(value, context);
  } catch {
    return null;
  }
}

export async function read(key) {
  return unseal(await command('GET', key), key);
}

export function write(key, value, seconds = retention) {
  return command('SET', key, encrypt(value, key), 'EX', seconds);
}

export async function readField(key, field) {
  return unseal(await command('HGET', key, field), `${key}:${field}`);
}

export function writeField(key, field, value) {
  return command('HSET', key, field, encrypt(value, `${key}:${field}`));
}

export async function readFields(key, fields) {
  if (!fields.length) return [];
  const values = await command('HMGET', key, ...fields);
  return values.map((value, index) => unseal(value, `${key}:${fields[index]}`));
}

export async function readAll(key) {
  const values = await command('HGETALL', key);
  const entries = [];
  for (let index = 0; index < values.length; index += 2) entries.push(unseal(values[index + 1], `${key}:${values[index]}`));
  return entries.filter(Boolean);
}
