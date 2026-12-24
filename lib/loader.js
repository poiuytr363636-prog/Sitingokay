import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createCipheriv, randomBytes, createHash } from 'node:crypto';
import { track } from './chat/stats';
import { configured } from './security';

// Клиент отдаётся не открытым текстом, а одной зашифрованной строкой:
// в ответе нет ни кода, ни названий методов, а ключ свой у каждого запроса,
// поэтому одинаковых файлов нет и сравнить две копии между собой не выйдет.
const bootstrap = `local source = "__SOURCE__"
local material = "__MATERIAL__"

local alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
local digits = {}
for position = 1, 64 do digits[alphabet:sub(position, position)] = position - 1 end

local function unpack64(text)
    local out, buffer, bits = {}, 0, 0
    for position = 1, #text do
        local value = digits[text:sub(position, position)]
        if value then
            buffer = buffer * 64 + value
            bits = bits + 6
            if bits >= 8 then
                bits = bits - 8
                out[#out + 1] = string.char(math.floor(buffer / 2 ^ bits) % 256)
                buffer = buffer % 2 ^ bits
            end
        end
    end
    return table.concat(out)
end

local band, bxor, bnot, rshift, lrotate = bit32.band, bit32.bxor, bit32.bnot, bit32.rshift, bit32.lrotate
local byte, char, concat = string.byte, string.char, table.concat

local function add32(...)
    local sum = 0
    for index = 1, select("#", ...) do sum = sum + (select(index, ...) or 0) end
    return sum % 4294967296
end

local function chacha(key, nonce, counter, message)
    local function word(chunk, index)
        return byte(chunk, index) + byte(chunk, index + 1) * 0x100 + byte(chunk, index + 2) * 0x10000 + byte(chunk, index + 3) * 0x1000000
    end
    local state = { 0x61707865, 0x3320646e, 0x79622d32, 0x6b206574 }
    for index = 0, 7 do state[#state + 1] = word(key, index * 4 + 1) end
    state[#state + 1] = counter
    for index = 0, 2 do state[#state + 1] = word(nonce, index * 4 + 1) end

    local function quarter(values, a, b, c, d)
        values[a] = add32(values[a], values[b]); values[d] = lrotate(bxor(values[d], values[a]), 16)
        values[c] = add32(values[c], values[d]); values[b] = lrotate(bxor(values[b], values[c]), 12)
        values[a] = add32(values[a], values[b]); values[d] = lrotate(bxor(values[d], values[a]), 8)
        values[c] = add32(values[c], values[d]); values[b] = lrotate(bxor(values[b], values[c]), 7)
    end

    local working = {}
    for index = 1, 16 do working[index] = state[index] end
    local blocks, offset = {}, 1
    while offset <= #message do
        for _ = 1, 10 do
            quarter(working, 1, 5, 9, 13)
            quarter(working, 2, 6, 10, 14)
            quarter(working, 3, 7, 11, 15)
            quarter(working, 4, 8, 12, 16)
            quarter(working, 1, 6, 11, 16)
            quarter(working, 2, 7, 12, 13)
            quarter(working, 3, 8, 9, 14)
            quarter(working, 4, 5, 10, 15)
        end
        local keystream = {}
        for index = 1, 16 do
            local value = add32(working[index], state[index])
            keystream[index] = char(value % 256, math.floor(value / 0x100) % 256, math.floor(value / 0x10000) % 256, math.floor(value / 0x1000000) % 256)
        end
        local stream = concat(keystream)
        local slice = message:sub(offset, offset + 63)
        local output = {}
        for index = 1, #slice do output[index] = char(bxor(byte(slice, index), byte(stream, index))) end
        blocks[#blocks + 1] = concat(output)
        offset = offset + 64
        state[13] = add32(state[13], 1)
        for index = 1, 16 do working[index] = state[index] end
    end
    return concat(blocks)
end

local keys = unpack64(material)
local plain = chacha(keys:sub(1, 32), keys:sub(33, 44), 0, unpack64(source))
local compile = loadstring or load
if type(compile) ~= "function" then error("Orbit: нужен исполнитель со loadstring") end
local chunk = compile(plain, "orbit")
if type(chunk) ~= "function" then error("Orbit: не удалось распаковать скрипт") end
return chunk()
`;

function pack(script) {
  const source = script.trimStart();
  const key = randomBytes(32);
  const nonce = randomBytes(12);
  const cipher = createCipheriv('chacha20', key, Buffer.concat([Buffer.alloc(4), nonce]));
  const sealed = Buffer.concat([cipher.update(source, 'utf8'), cipher.final()]);
  const material = Buffer.concat([key, nonce]).toString('base64url');
  const body = bootstrap.replace('__MATERIAL__', material).replace('__SOURCE__', sealed.toString('base64url'));
  return { body, digest: createHash('sha256').update(source).digest('hex').slice(0, 16) };
}

function send(body) {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function sdk(request, base, space) {
  const [client, body] = await Promise.all([
    readFile(path.join(process.cwd(), 'orbit-client.lua'), 'utf8'),
    readFile(path.join(process.cwd(), 'public', 'orbit-sdk-body.lua'), 'utf8'),
  ]);
  const start = client.indexOf('local bit = bit32');
  const marker = '\nupgrade_shield()';
  const end = client.indexOf(marker) + marker.length;
  if (start < 0 || end <= start) throw new Error('Orbit: не нашёл защиту в клиенте');
  const origin = new URL(request.url).origin;
  const script = body
    .replace('--@ORBIT_BLOCK@', client.slice(start, end))
    .replaceAll('__ORBIT_SDK__', space ? `${origin}/api/${space}/sdk.lua` : `${origin}/orbit-sdk.lua`)
    .replaceAll('__ORBIT_ORIGIN__', origin)
    .replaceAll('__ORBIT_BASE__', base)
    .replaceAll('__ORBIT_SPACE__', space || '');
  return send(pack(script).body);
}

export async function loader(request, base, hint) {
  const template = await readFile(path.join(process.cwd(), 'public', 'orbit-template.lua'), 'utf8');
  const origin = new URL(request.url).origin;
  if (configured()) await track('runs');
  const script = template
    .replaceAll('__ORBIT_ORIGIN__', origin)
    .replaceAll('__ORBIT_BASE__', base)
    .replaceAll('__ORBIT_AUTH__', `Orbit/auth${base.replace(/\D/g, '')}.json`)
    .replaceAll('__ORBIT_HINT__', hint);
  return send(pack(script).body);
}
