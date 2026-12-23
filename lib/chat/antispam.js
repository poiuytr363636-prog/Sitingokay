import { isAdmin } from './access';
import { punish } from './moderation';
import { seal } from '../security';
import { ChatError, command } from './store';

const limits = {
  send: { count: 5, seconds: 10 },
  edit: { count: 10, seconds: 30 },
  react: { count: 20, seconds: 30 },
  upload: { count: 5, seconds: 60 },
  cfgup: { count: 3, seconds: 60 },
  group: { count: 5, seconds: 3600 },
  friend: { count: 15, seconds: 60 },
};

async function strike(uid) {
  const key = `orbit:strikes:${uid}`;
  const strikes = await command('INCR', key);
  if (strikes === 1) await command('EXPIRE', key, 600);
  if (strikes < 3) throw new ChatError('Не так быстро. Подождите несколько секунд.', 429);
  await command('DEL', key);
  await punish(uid, 'mute', 300, 'seconds');
  throw new ChatError('Автомут на 5 минут за спам.', 429);
}

export async function guardAction(uid, path, body) {
  const action = path.startsWith('friend/') ? 'friend' : path;
  if (!Object.hasOwn(limits, action) || await isAdmin(uid)) return;
  const { count, seconds } = limits[action];
  const key = `orbit:limit:${action}:${uid}:${Math.floor(Date.now() / 1000 / seconds)}`;
  const used = await command('INCR', key);
  if (used === 1) await command('EXPIRE', key, seconds);
  if (used > count) await strike(uid);
  if (action !== 'send' || typeof body.text !== 'string') return;
  if (body.text.length > 500) throw new ChatError('Сообщение длиннее 500 символов.');
  const text = body.text.trim().toLowerCase();
  if (!text) return;
  const last = `orbit:last_text:${uid}`;
  const fingerprint = seal(text);
  if (await command('GET', last) === fingerprint) throw new ChatError('Это сообщение вы только что отправили.', 429);
  await command('SET', last, fingerprint, 'EX', 30);
}
