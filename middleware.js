import { NextResponse } from 'next/server';

const windows = new Map();

export function middleware(request) {
  const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const now = Date.now();
  let entry = windows.get(ip);
  if (!entry || now - entry.start > 10000) {
    if (windows.size > 5000) windows.clear();
    entry = { start: now, count: 0 };
    windows.set(ip, entry);
  }
  entry.count += 1;
  if (entry.count <= 60) return NextResponse.next();
  return NextResponse.json({ ok: false, error: 'Слишком много запросов. Подождите.' }, { status: 429, headers: { 'Retry-After': '10' } });
}

export const config = { matcher: ['/api/:path*', '/orbit.lua'] };
