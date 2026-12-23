import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';

export const dynamic = 'force-dynamic';

async function load(url) {
  try {
    const response = await fetch(url, { next: { revalidate: 600 }, signal: AbortSignal.timeout(6000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function safeImage(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.endsWith('.rbxcdn.com') ? url.href : null;
  } catch {
    return null;
  }
}

async function get(request) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^\d{1,16}$/.test(id)) return NextResponse.json({ error: 'Неверный ID.' }, { status: 400 });
  const [user, friends, followers, picture] = await Promise.all([
    load(`https://users.roblox.com/v1/users/${id}`),
    load(`https://friends.roblox.com/v1/users/${id}/friends/count`),
    load(`https://friends.roblox.com/v1/users/${id}/followers/count`),
    load(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${id}&size=352x352&format=Png`),
  ]);
  const profile = user && {
    name: user.name,
    display: user.displayName,
    about: String(user.description || '').slice(0, 300),
    created: user.created,
    banned: Boolean(user.isBanned),
    verified: Boolean(user.hasVerifiedBadge),
  };
  return NextResponse.json({ profile: profile || null, friends: friends?.count ?? null, followers: followers?.count ?? null, avatar: safeImage(picture?.data?.[0]?.imageUrl) }, { headers: { 'Cache-Control': 'private, max-age=600' } });
}

export const GET = guard(get);
