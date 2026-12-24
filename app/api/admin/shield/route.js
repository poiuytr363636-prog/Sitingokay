import { NextResponse } from 'next/server';
import { guard } from '../../../../lib/admin';
import { pardon, sanctions } from '../../../../lib/chat/moderation';
import { clearFlag, saveShieldSettings, shieldSettings } from '../../../../lib/chat/shield';
import { command, unseal } from '../../../../lib/chat/store';
import { findUsers, parseUid } from '../../../../lib/chat/users';

export const dynamic = 'force-dynamic';

async function get() {
  try {
    const [settings, ids] = await Promise.all([shieldSettings(), command('SMEMBERS', 'orbit:tampered')]);
    const uids = ids.map(Number).filter(Boolean);
    if (!uids.length) return NextResponse.json({ settings, flagged: [] });
    const [names, states, values] = await Promise.all([findUsers(uids), Promise.all(uids.map(sanctions)), command('MGET', ...uids.map((uid) => `orbit:tamper:${uid}`))]);
    const flagged = uids
      .map((uid, index) => ({ uid, name: names[index]?.display || String(uid), muted: states[index].muted, banned: states[index].banned, tamper: unseal(values[index], `orbit:tamper:${uid}`) }))
      .sort((left, right) => String(right.tamper?.at || '').localeCompare(String(left.tamper?.at || '')));
    return NextResponse.json({ settings, flagged }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Не удалось загрузить защиту.' }, { status: 503 });
  }
}

async function post(request) {
  try {
    const body = await request.json();
    if (body.action === 'unmute') {
      await pardon(parseUid(body.uid), 'mute');
      return NextResponse.json({ ok: true, settings: await shieldSettings() });
    }
    if (body.action === 'clear') {
      await clearFlag(parseUid(body.uid));
      return NextResponse.json({ ok: true, settings: await shieldSettings() });
    }
    return NextResponse.json({ ok: true, settings: await saveShieldSettings(body) });
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Не удалось сохранить.' }, { status: 400 });
  }
}

export const GET = guard(get, { owner: true });
export const POST = guard(post, { owner: true });
