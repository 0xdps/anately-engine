import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Store } from '../src/storage.ts';

it('moves ids stored before the rename (glass: keys) to the new keys once', () => {
  const data = new Map([['glass:acme:id', 'old-device']]);
  globalThis.localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  } as Storage;
  const store = new Store('acme', 'localStorage');
  assert.equal(store.distinctId(), 'old-device');
  assert.deepEqual([...data], [['anately:acme:id', 'old-device']]);
});
