const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../src/history.mjs');
const items = [
  { id: 'a', at: '2026-11-26T10:00:00Z', text: 'Langdock plus Claude für Power User' },
  { id: 'b', at: '2026-11-26T12:00:00Z', text: 'kurz' },
  { id: 'c', at: '2026-11-25T09:00:00Z', text: 'ein alter Prompt, den ich oft brauche', pinned: true },
  { id: 'd', at: '2026-11-26T11:00:00Z', text: '', error: 'Network error' },
];
const ids = (list) => list.map((i) => i.id);

test('newest first, pinned always on top', async () => {
  const { viewHistory } = await load();
  assert.deepEqual(ids(viewHistory(items)), ['c', 'b', 'd', 'a']);
});

test('oldest and longest sorts keep pinned on top', async () => {
  const { viewHistory } = await load();
  assert.deepEqual(ids(viewHistory(items, { sort: 'oldest' })), ['c', 'a', 'd', 'b']);
  assert.deepEqual(ids(viewHistory(items, { sort: 'longest' })), ['c', 'a', 'b', 'd']);
});

test('search matches every word, case-insensitive, including errors', async () => {
  const { viewHistory } = await load();
  assert.deepEqual(ids(viewHistory(items, { query: 'claude LANGDOCK' })), ['a']);
  assert.deepEqual(ids(viewHistory(items, { query: 'network' })), ['d']);
  assert.deepEqual(ids(viewHistory(items, { query: 'nichts davon' })), []);
});

test('pinned only', async () => {
  const { viewHistory } = await load();
  assert.deepEqual(ids(viewHistory(items, { pinnedOnly: true })), ['c']);
});

test('does not reorder the input array', async () => {
  const { viewHistory } = await load();
  const copy = items.slice();
  viewHistory(copy, { sort: 'oldest' });
  assert.deepEqual(ids(copy), ids(items));
});
