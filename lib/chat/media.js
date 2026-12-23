import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { download } from './remote';
import { ChatError, command, read, write, writeField, retention } from './store';
import { photosPerUser } from './limits';
import { clean, findUser } from './users';

function open(bytes, options) {
  return sharp(bytes, { limitInputPixels: 60000000, ...options });
}

async function normalize(bytes) {
  const source = await open(bytes).metadata().catch(() => null);
  if (!source) throw new ChatError('Файл не является картинкой.');
  if (source.format === 'gif' && bytes.length <= 3000000) return { bytes, mime: 'image/gif', w: source.width, h: source.pageHeight || source.height };
  const pipeline = open(bytes).rotate().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true });
  const encoded = source.hasAlpha ? pipeline.png({ compressionLevel: 9 }) : pipeline.jpeg({ quality: 90 });
  const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
  return { bytes: data, mime: `image/${info.format}`, w: info.width, h: info.height };
}

async function enforceLimit(uid, id) {
  const own = `orbit:images:${uid}`;
  const now = Date.now();
  await command('ZADD', 'orbit:images', now, id);
  await command('ZREMRANGEBYSCORE', 'orbit:images', '-inf', now - retention * 1000);
  await command('ZADD', own, now, id);
  await command('EXPIRE', own, retention);
  const excess = await command('ZREVRANGEBYSCORE', own, '+inf', '-inf', 'LIMIT', photosPerUser, 50);
  for (const stale of excess) {
    await command('DEL', `orbit:image:${stale}`);
    await command('ZREM', 'orbit:images', stale);
    await command('ZREM', own, stale);
  }
}

async function source(body) {
  if (typeof body.data === 'string') return Buffer.from(body.data, 'base64');
  try {
    return (await download(body.url)).bytes;
  } catch (error) {
    if (!body.fallback) throw error;
    return (await download(body.fallback)).bytes;
  }
}

export async function upload(uid, body) {
  const { bytes, ...details } = await normalize(await source(body));
  const image = { id: randomBytes(12).toString('hex'), ...details };
  await write(`orbit:image:${image.id}`, { ...image, data: bytes.toString('base64') });
  await enforceLimit(uid, image.id);
  return { id: image.id, mime: image.mime };
}

export async function findImage(id) {
  const image = await read(`orbit:image:${clean(id, 32)}`);
  if (!image) throw new ChatError('Картинка удалена из хранилища.', 404);
  return image;
}

async function still(link, size) {
  const { bytes } = await download(link);
  return { mime: 'image/png', bytes: await open(bytes).resize(size, size, { fit: 'inside', withoutEnlargement: true }).png().toBuffer() };
}

export function thumbnail(link) {
  return still(link, 256);
}

export function gifThumbnail(link) {
  return still(link, 480);
}

export async function gifVideo(link) {
  const file = await download(link);
  if (!file.mime.startsWith('video/')) throw new ChatError('Это не видео.');
  return file;
}

async function animation(id) {
  const image = await findImage(id);
  const bytes = Buffer.from(image.data, 'base64');
  const metadata = await open(bytes).metadata();
  const frames = metadata.pages || 1;
  const step = Math.ceil(frames / 64);
  const pages = Array.from({ length: Math.ceil(frames / step) }, (unused, index) => index * step);
  const scale = Math.min(1, 128 / Math.max(image.w, image.h));
  const cw = Math.max(1, Math.round(image.w * scale));
  const ch = Math.max(1, Math.round(image.h * scale));
  const cols = Math.min(8, pages.length);
  const delays = pages.map((page) => (metadata.delay?.slice(page, page + step).reduce((total, delay) => total + (delay || 100), 0)) || 100);
  return { bytes, pages, meta: { n: pages.length, cw, ch, cols, rows: Math.ceil(pages.length / cols), delays } };
}

export async function gifMeta(id) {
  return (await animation(id)).meta;
}

export async function gifSheet(id) {
  const { bytes, pages, meta } = await animation(id);
  const { cw, ch, cols, rows } = meta;
  const layers = await Promise.all(pages.map(async (page, index) => ({
    input: await open(bytes, { page }).resize(cw, ch, { fit: 'fill' }).png().toBuffer(),
    left: (index % cols) * cw,
    top: Math.floor(index / cols) * ch,
  })));
  const canvas = sharp({ create: { width: cols * cw, height: rows * ch, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  return { mime: 'image/png', bytes: await canvas.composite(layers).png().toBuffer() };
}

export async function uploadConfig(body) {
  if (typeof body.data !== 'string' || body.data.length > 60000) throw new ChatError('Конфиг слишком большой.', 413);
  const config = { id: randomBytes(12).toString('hex'), name: clean(body.name, 40) || 'Config', data: body.data };
  await write(`orbit:cfg:${config.id}`, config);
  return { id: config.id };
}

export async function downloadConfig(id) {
  const config = await read(`orbit:cfg:${clean(id, 32)}`);
  if (!config) throw new ChatError('expired', 404);
  return { data: config.data };
}

export async function setArt(uid, body) {
  const kind = body.kind === 'banner' ? 'banner' : 'pfp';
  const user = await findUser(uid);
  const image = body.image ? await findImage(body.image) : null;
  user[kind] = body.clear ? null : image ? { id: image.id, mime: image.mime } : clean(body.asset, 79);
  await writeField('orbit:users', uid, user);
  return {};
}
