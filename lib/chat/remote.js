import { lookup } from 'node:dns';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import { ChatError } from './store';

const blocked = new BlockList();
for (const [network, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]])
  blocked.addSubnet(network, prefix, 'ipv4');

function publicLookup(host, options, callback) {
  lookup(host, { ...options, family: 4, all: true }, (error, addresses) => {
    if (error) return callback(error);
    if (addresses.some(({ address }) => blocked.check(address, 'ipv4'))) return callback(new Error('Private address'));
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, 4);
  });
}

function request(url, options) {
  return new Promise((resolve, reject) => {
    const outgoing = https.request(url, { ...options, lookup: publicLookup, signal: AbortSignal.timeout(8000) }, resolve);
    outgoing.on('error', reject);
    outgoing.end(options.body);
  });
}

async function collect(response, limit, truncate) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response) {
    chunks.push(chunk);
    size += chunk.length;
    if (size <= limit) continue;
    if (!truncate) throw new ChatError('Файл слишком большой.', 413);
    break;
  }
  return Buffer.concat(chunks);
}

export async function download(link, { limit = 4000000, truncate = false, method = 'GET', body, headers = {} } = {}, redirects = 3) {
  const url = URL.canParse(link) ? new URL(link) : null;
  if (url?.protocol !== 'https:' || url.port || isIP(url.hostname.replace(/^\[|\]$/g, ''))) throw new ChatError('Ссылка не поддерживается.');
  const response = await request(url, { method, body, headers: { 'User-Agent': 'OrbitChat/1.0', ...headers } });
  const { statusCode, headers: received } = response;
  if (statusCode >= 300 && statusCode < 400 && received.location && redirects) {
    response.resume();
    return download(new URL(received.location, url).href, { limit, truncate }, redirects - 1);
  }
  if (statusCode !== 200) {
    response.resume();
    throw new ChatError('Не удалось скачать файл.', 502);
  }
  return { bytes: await collect(response, limit, truncate), mime: received['content-type'] || '' };
}
