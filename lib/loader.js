import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { track } from './chat/stats';
import { configured } from './security';

export async function loader(request, base, hint) {
  const template = await readFile(path.join(process.cwd(), 'public', 'orbit-template.lua'), 'utf8');
  const origin = new URL(request.url).origin;
  if (configured()) await track('runs');
  const script = template
    .replaceAll('__ORBIT_ORIGIN__', origin)
    .replaceAll('__ORBIT_BASE__', base)
    .replaceAll('__ORBIT_AUTH__', `Orbit/auth${base.replace(/\D/g, '')}.json`)
    .replaceAll('__ORBIT_HINT__', hint);
  return new Response(script, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}
