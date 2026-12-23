import { cookies } from 'next/headers';
import { configured, validSession } from '../lib/security';
import Admin from './admin-client';

export const dynamic = 'force-dynamic';

const requirements = {
  UPSTASH_REDIS_REST_URL: 1,
  UPSTASH_REDIS_REST_TOKEN: 1,
  ADMIN_USERNAME: 1,
  ADMIN_PASSWORD: 16,
  SESSION_SECRET: 32,
  DATA_ENCRYPTION_KEY: 32,
};

export default async function Page() {
  const store = await cookies();
  const missing = Object.entries(requirements).filter(([name, length]) => !(process.env[name]?.length >= length));
  return <Admin ready={configured()} missing={missing} signed_in={validSession(store.get('orbit_admin')?.value)} />;
}
