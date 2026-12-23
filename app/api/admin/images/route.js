import { NextResponse } from 'next/server';
import { findImage } from '../../../../lib/chat/media';
import { authenticated } from '../../../../lib/security';

export async function GET(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  try {
    const image = await findImage(new URL(request.url).searchParams.get('id'));
    return new Response(Buffer.from(image.data, 'base64'), { headers: { 'Content-Type': image.mime, 'Cache-Control': 'private, max-age=3600' } });
  } catch {
    return NextResponse.json({ error: 'Картинка не найдена.' }, { status: 404 });
  }
}
