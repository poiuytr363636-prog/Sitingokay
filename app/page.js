import { cookies } from 'next/headers';
import { adminSession } from '../lib/admin';
import { configured } from '../lib/security';
import Admin from './admin-client';

export const dynamic = 'force-dynamic';

const storage = process.env.REDIS_URL
  ? { REDIS_URL: 1 }
  : { UPSTASH_REDIS_REST_URL: 1, UPSTASH_REDIS_REST_TOKEN: 1 };

const requirements = {
  ...storage,
  ADMIN_USERNAME: 1,
  ADMIN_PASSWORD: 16,
  SESSION_SECRET: 32,
  DATA_ENCRYPTION_KEY: 32,
};

export default async function Page() {
  const store = await cookies();
  const missing = Object.entries(requirements).filter(([name, length]) => !(process.env[name]?.length >= length));
  return <Admin ready={configured()} missing={missing} session={await adminSession(store.get('orbit_admin')?.value, store.get('orbit_space')?.value).catch(() => null)} />;
}
