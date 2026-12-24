import { connect as tcpConnect } from 'node:net';
import { connect as tlsConnect } from 'node:tls';

const timeout = 10000;

function link() {
  return (globalThis.__orbitRedisLink ||= { socket: null, buffer: '', batches: [], connecting: null, done: false });
}

function encode(commands) {
  let output = '';
  for (const command of commands) {
    output += `*${command.length}\r\n`;
    for (const argument of command) {
      const value = String(argument);
      output += `$${Buffer.byteLength(value)}\r\n${value}\r\n`;
    }
  }
  return output;
}

function readReply(state) {
  if (!state.buffer.length) return null;
  const start = state.buffer.indexOf('\r\n');
  if (start < 0) return null;
  const kind = state.buffer[0];
  if (kind === '$') {
    const length = Number(state.buffer.slice(1, start));
    if (length < 0) return { value: null, next: start + 2 };
    const end = start + 2 + length;
    if (state.buffer.length < end + 2) return null;
    return { value: Buffer.from(state.buffer.slice(start + 2, end), 'latin1').toString('utf8'), next: end + 2 };
  }
  if (kind === '*' || kind === '~') {
    const count = Number(state.buffer.slice(1, start));
    if (count < 0) return { value: null, next: start + 2 };
    const values = [];
    let position = start + 2;
    for (let index = 0; index < count; index += 1) {
      const inner = readReply({ buffer: state.buffer.slice(position) });
      if (!inner) return null;
      values.push(inner.value);
      position += inner.next;
    }
    return { value: values, next: position };
  }
  const line = state.buffer.slice(1, start);
  if (kind === ':') return { value: Number(line), next: start + 2 };
  if (kind === '-') return { value: { error: line }, next: start + 2 };
  if (kind === '+' || kind === ',') return { value: Buffer.from(line, 'latin1').toString('utf8'), next: start + 2 };
  return { value: null, next: start + 2 };
}

function settle(batch, error) {
  clearTimeout(batch.timer);
  if (error) batch.reject(error);
  else if (batch.failure) batch.reject(new Error('Storage unavailable'));
  else batch.resolve(batch.results);
}

function drain() {
  const state = link();
  for (;;) {
    const reply = readReply(state);
    if (!reply) return;
    state.buffer = state.buffer.slice(reply.next);
    const batch = state.batches[0];
    if (!batch) continue;
    batch.remaining -= 1;
    if (reply.value && typeof reply.value === 'object' && reply.value.error && !Array.isArray(reply.value)) batch.failure = reply.value.error;
    else batch.results.push(reply.value);
    if (batch.remaining <= 0) {
      state.batches.shift();
      settle(batch, batch.failure ? new Error(batch.failure) : null);
    }
  }
}

function drop(error) {
  const state = link();
  if (state.socket) state.socket.destroy();
  state.socket = null;
  state.connecting = null;
  state.buffer = '';
  for (const batch of state.batches.splice(0)) settle(batch, error || new Error('Storage unavailable'));
}

function ready() {
  const state = link();
  if (state.socket) return Promise.resolve(state.socket);
  if (state.connecting) return state.connecting;
  state.connecting = new Promise((resolve, reject) => {
    let url;
    try {
      url = new URL(process.env.REDIS_URL);
    } catch {
      reject(new Error('Storage unavailable'));
      return;
    }
    const secure = url.protocol === 'rediss:';
    const options = { host: url.hostname, port: Number(url.port || 6379), family: 4 };
    const socket = secure ? tlsConnect({ ...options, servername: url.hostname }) : tcpConnect(options);
    state.socket = socket;
    socket.setNoDelay(true);
    socket.setKeepAlive(true, 30000);
    socket.on('data', (chunk) => {
      state.buffer += chunk.toString('binary');
      drain();
    });
    socket.on('error', (error) => drop(error));
    socket.on('close', () => drop(new Error('Storage unavailable')));
    const password = decodeURIComponent(url.password || '');
    const commands = [];
    if (url.username) commands.push(['AUTH', decodeURIComponent(url.username), password]);
    else if (password) commands.push(['AUTH', password]);
    const database = Number(url.pathname.replace('/', '') || 0);
    if (database) commands.push(['SELECT', database]);
    if (!commands.length) {
      state.connecting = null;
      resolve(socket);
      return;
    }
    const batch = {
      remaining: commands.length,
      results: [],
      failure: null,
      resolve: () => {
        state.connecting = null;
        resolve(socket);
      },
      reject: (error) => {
        state.connecting = null;
        reject(error);
      },
    };
    state.batches.push(batch);
    socket.write(encode(commands));
  });
  return state.connecting;
}

export async function pipeline(commands) {
  if (!commands.length) return [];
  const socket = await ready();
  return new Promise((resolve, reject) => {
    const batch = { remaining: commands.length, results: [], failure: null, resolve, reject, timer: null };
    batch.timer = setTimeout(() => drop(new Error('Storage unavailable')), timeout);
    link().batches.push(batch);
    socket.write(encode(commands));
  });
}
