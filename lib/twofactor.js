import { read, write } from './chat/store';
import { check, generateSecret, link } from './totp';

const key = 'orbit:admin:2fa';
const life = 365 * 24 * 60 * 60;

export async function state() {
  const stored = (await read(key)) || {};
  return { enabled: Boolean(stored.enabledAt), pending: stored.pending || '', secret: stored.secret || '', at: stored.enabledAt || '' };
}

export async function begin() {
  const current = await state();
  if (current.enabled) return { enabled: true, secret: '', uri: '' };
  const secret = generateSecret();
  await write(key, { pending: secret }, 3600);
  return { enabled: false, secret, uri: link(secret) };
}

export async function confirm(value) {
  const current = await state();
  if (current.enabled) return { ok: true };
  if (!current.pending || !check(current.pending, value)) return { ok: false, error: 'Код не подошёл. Проверьте время на телефоне.' };
  await write(key, { secret: current.pending, enabledAt: new Date().toISOString() }, life);
  return { ok: true };
}

export async function disable(value) {
  const current = await state();
  if (!current.enabled) return { ok: true };
  if (!check(current.secret, value)) return { ok: false, error: 'Код не подошёл.' };
  await write(key, {}, 60);
  return { ok: true };
}

export async function required(value) {
  const current = await state();
  if (!current.enabled) return { needed: false };
  if (check(current.secret, value)) return { needed: true, ok: true };
  return { needed: true, ok: false };
}
