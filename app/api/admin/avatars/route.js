import { NextResponse } from 'next/server';
import { authenticated } from '../../../../lib/security';

export async function GET(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  const ids = [...new Set((new URL(request.url).searchParams.get('ids') || '').split(',').filter((id) => /^\d{1,20}$/.test(id)))].slice(0, 100);
  if (!ids.length) return NextResponse.json({ avatars: {} });
  try {
    const url = new URL('https://thumbnails.roblox.com/v1/users/avatar-headshot');
    url.search = new URLSearchParams({ userIds: ids.join(','), size: '48x48', format: 'Png', isCircular: 'true' }).toString();
    const response = await fetch(url, { next: { revalidate: 300 } });
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.data)) throw new Error('Avatar service unavailable');
    const avatars = {};
    for (const item of data.data) {
      if (item.state !== 'Completed' || typeof item.imageUrl !== 'string') continue;
      const image = new URL(item.imageUrl);
      if (image.protocol !== 'https:' || !(image.hostname === 'rbxcdn.com' || image.hostname.endsWith('.rbxcdn.com'))) continue;
      avatars[String(item.targetId)] = image.href;
    }
    return NextResponse.json({ avatars }, { headers: { 'Cache-Control': 'private, max-age=300' } });
  } catch {
    return NextResponse.json({ avatars: {} });
  }
}
