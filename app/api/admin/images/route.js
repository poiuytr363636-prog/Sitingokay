import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { findImage } from '../../../../lib/chat/media';

async function get(request, session) {
  try {
    const image = await findImage(new URL(request.url).searchParams.get('id'));
    return new Response(Buffer.from(image.data, 'base64'), { headers: { 'Content-Type': image.mime, 'Cache-Control': 'private, max-age=3600' } });
  } catch {
    return NextResponse.json({ error: 'Картинка не найдена.' }, { status: 404 });
  }
}

export const GET = guard(get);
