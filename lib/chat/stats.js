import { redis } from '../security';
import { command } from './store';

export const metrics = ['runs', 'keys', 'logins', 'messages', 'groups'];
const history = 30;

const day = (ago) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);

export async function track(metric) {
  const key = `orbit:stats:${metric}:${day(0)}`;
  try {
    await redis([['INCR', key], ['EXPIRE', key, (history + 1) * 86400]]);
  } catch (error) {
    console.error(error);
  }
}

export async function dailyStats() {
  const days = Array.from({ length: history }, (_, index) => day(history - 1 - index));
  const values = await command('MGET', ...metrics.flatMap((metric) => days.map((date) => `orbit:stats:${metric}:${date}`)));
  return { days, series: Object.fromEntries(metrics.map((metric, row) => [metric, days.map((_, column) => Number(values[row * history + column]) || 0)])) };
}
