import { randomBytes, randomInt } from 'node:crypto';
import { command, readAll, readField, writeField } from './chat/store';
import { seal } from './security';
import { runIn } from './space';

const root = (task) => runIn('', task);
const valid = (id) => /^\d{7}$/.test(id);

export function findHelper(id) {
  return valid(id) ? root(() => readField('orbit:helpers', id)) : null;
}

export function listHelpers() {
  return root(async () => (await readAll('orbit:helpers')).sort((left, right) => left.created - right.created));
}

async function assign(helper) {
  const key = `orbit-helper-${randomBytes(24).toString('hex')}`;
  if (helper.hash) await command('DEL', `orbit:helperkey:${helper.hash}`);
  const next = { ...helper, hash: seal(key), version: randomBytes(4).toString('hex') };
  await writeField('orbit:helpers', next.id, next);
  await command('SET', `orbit:helperkey:${next.hash}`, next.id);
  return { id: next.id, key };
}

export function createHelper(name) {
  return root(async () => {
    let id;
    do id = String(randomInt(1000000, 10000000));
    while (await readField('orbit:helpers', id));
    return assign({ id, name, created: Date.now() });
  });
}

export function renewHelper(id) {
  return root(async () => {
    const helper = await findHelper(id);
    return helper && assign(helper);
  });
}

export function deleteHelper(id) {
  return root(async () => {
    const helper = await findHelper(id);
    if (!helper) return;
    await command('DEL', `orbit:helperkey:${helper.hash}`);
    await command('HDEL', 'orbit:helpers', id);
  });
}

export function helperByKey(key) {
  return root(async () => {
    const id = await command('GET', `orbit:helperkey:${seal(key)}`);
    return id ? findHelper(id) : null;
  });
}
