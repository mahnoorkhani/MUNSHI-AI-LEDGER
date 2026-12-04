import assert from 'node:assert/strict';
import test from 'node:test';
import { ClientTtlCache, TEN_MINUTES_MS } from './clientCache';

test('ClientTtlCache caches values for 10 minutes and expires afterwards', () => {
  const cache = new ClientTtlCache<string>(TEN_MINUTES_MS);
  const t0 = 1_000_000;
  cache.set('sig1', 'Summary text', t0);

  assert.equal(cache.get('sig1', t0 + 5 * 60 * 1000), 'Summary text');
  assert.equal(cache.get('sig1', t0 + TEN_MINUTES_MS - 1), 'Summary text');
  assert.equal(cache.get('sig1', t0 + TEN_MINUTES_MS), null);
});

test('ClientTtlCache evicts oldest entry when maxEntries is reached', () => {
  const cache = new ClientTtlCache<string>(TEN_MINUTES_MS, 2);
  cache.set('a', '1', 100);
  cache.set('b', '2', 100);
  cache.set('c', '3', 100);

  assert.equal(cache.get('a', 100), null);
  assert.equal(cache.get('b', 100), '2');
  assert.equal(cache.get('c', 100), '3');
});
