import { cookies } from 'next/headers';
import { configured, validSession } from '../lib/security';
import Admin from './admin-client';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const store = await cookies();
  return <Admin ready={configured()} signedIn={validSession(store.get('orbit_admin')?.value)} />;
}
