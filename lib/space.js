import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage();

export const space = () => storage.getStore() || '';

export function runIn(id, task) {
  return storage.run(id, task);
}
