import { NextResponse } from 'next/server';
import { allRooms, directPeers, findGroup, public_rooms } from '../../../../lib/chat/rooms';
import { findUsers } from '../../../../lib/chat/users';
import { authenticated } from '../../../../lib/security';

export const dynamic = 'force-dynamic';

async function label(room) {
  const peers = directPeers(room);
  if (peers) return `Личка: ${(await findUsers(peers)).map((user) => `${user.display} (@${user.name})`).join(' и ')}`;
  if (Object.hasOwn(public_rooms, room)) return public_rooms[room];
  const group = await findGroup(room.slice(4));
  return `Группа: ${group?.name || room.slice(4)}`;
}

export async function GET(request) {
  if (!authenticated(request)) return NextResponse.json({ error: 'Нет доступа.' }, { status: 401 });
  try {
    const rooms = await allRooms();
    return NextResponse.json({ rooms: await Promise.all(rooms.map(async (room) => ({ room, label: await label(room) }))) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить комнаты.' }, { status: 503 });
  }
}
