import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { track } from './chat/stats';
import { configured } from './security';

export async function sdk(request, base, space) {
  const [client, body] = await Promise.all([
    readFile(path.join(process.cwd(), 'orbit-client.lua'), 'utf8'),
    readFile(path.join(process.cwd(), 'public', 'orbit-sdk-body.lua'), 'utf8'),
  ]);
  const start = client.indexOf('local bit = bit32');
  const marker = '\nupgrade_shield()';
  const end = client.indexOf(marker) + marker.length;
  if (start < 0 || end <= start) throw new Error('Orbit: не нашёл защиту в клиенте');
  const origin = new URL(request.url).origin;
  const script = body
    .replace('--@ORBIT_BLOCK@', client.slice(start, end))
    .replaceAll('__ORBIT_SDK__', space ? `${origin}/api/${space}/sdk.lua` : `${origin}/orbit-sdk.lua`)
    .replaceAll('__ORBIT_ORIGIN__', origin)
    .replaceAll('__ORBIT_BASE__', base)
    .replaceAll('__ORBIT_SPACE__', space || '');
  return new Response(script, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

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
