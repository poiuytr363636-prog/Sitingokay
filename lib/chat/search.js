import { history } from './messages';
import { download } from './remote';
import { directRoom, findGroup } from './rooms';
import { ChatError, command } from './store';
import { clean, findUsers } from './users';

export async function searchImages(query) {
  const term = clean(query.get('q'), 80);
  if (!term) return { results: [], more: false };
  const page = Math.min(12, Math.max(1, Number(query.get('page')) || 1));
  const { bytes } = await download(`https://api.openverse.org/v1/images/?${new URLSearchParams({ q: term, page, page_size: 20, mature: false })}`);
  const data = JSON.parse(bytes.toString());
  const results = (data.results || []).map((item) => ({ id: item.id, url: item.url, thumb: item.thumbnail || item.url, title: item.title || term, w: item.width, h: item.height }));
  return { results, more: page < Math.min(12, data.page_count || 0) };
}

function decode(value) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" };
  return value.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (match, entity) => entities[entity]).trim();
}

function metadata(html, property) {
  const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]*>`, 'i'))?.[0];
  return decode(tag?.match(/content=(["'])(.*?)\1/is)?.[2] || '');
}

export async function preview(link) {
  const { bytes, mime } = await download(link, { limit: 500000, truncate: true });
  if (!mime.startsWith('text/html')) throw new ChatError('Нет превью.', 404);
  const html = bytes.toString();
  return {
    title: (metadata(html, 'og:title') || decode(html.match(/<title[^>]*>([^<]*)/i)?.[1] || '')).slice(0, 140),
    desc: (metadata(html, 'og:description') || metadata(html, 'description')).slice(0, 240),
    site: metadata(html, 'og:site_name') || new URL(link).hostname,
    image: metadata(html, 'og:image'),
  };
}

export async function spell(value) {
  const words = clean(value, 200).split(',').filter((word) => /^[a-z']{1,32}$/i.test(word)).slice(0, 8);
  if (!words.length) return { r: {} };
  const body = new URLSearchParams({ language: 'en-US', text: words.join('\n') }).toString();
  const { bytes } = await download('https://api.languagetool.org/v2/check', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) } });
  const corrections = Object.fromEntries(words.map((word) => [word, '']));
  for (const match of JSON.parse(bytes.toString()).matches) {
    const word = match.context.text.slice(match.context.offset, match.context.offset + match.context.length);
    if (Object.hasOwn(corrections, word)) corrections[word] = match.replacements[0]?.value || '';
  }
  return { r: corrections };
}

async function accessibleRooms(uid) {
  const [peers, ids] = await Promise.all([command('SMEMBERS', `orbit:dms:${uid}`), command('SMEMBERS', `orbit:memberships:${uid}`)]);
  const users = await findUsers(peers);
  const groups = (await Promise.all(ids.map(findGroup))).filter(Boolean);
  return [
    { room: 'global', label: '#global' },
    ...users.map((user) => ({ room: directRoom(uid, user.uid), label: `@${user.name}` })),
    ...groups.map((group) => ({ room: `grp:${group.id}`, label: group.name })),
  ];
}

export async function searchChats(uid, value) {
  const term = clean(value, 64).toLowerCase();
  if (term.length < 2) return { results: [] };
  const results = [];
  for (const { room, label } of await accessibleRooms(uid)) {
    const { messages } = await history(room, -1, 1000);
    for (const message of messages)
      if (message.text.toLowerCase().includes(term)) results.push({ room, label, id: message.id, name: message.display, text: message.text.slice(0, 120) });
  }
  return { results: results.sort((left, right) => right.id - left.id).slice(0, 50) };
}
