import { sdk } from '../../lib/loader';

export const dynamic = 'force-dynamic';

export function GET(request) {
  return sdk(request, '/api', '');
}
