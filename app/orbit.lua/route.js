import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { track } from '../../lib/chat/stats';
import { configured } from '../../lib/security';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const template = await readFile(path.join(process.cwd(), 'public', 'orbit-template.lua'), 'utf8');
  const origin = new URL(request.url).origin;
  if (configured()) await track('runs');
  return new Response(template.replaceAll('__ORBIT_ORIGIN__', origin), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}
