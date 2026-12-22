const test = require('node:test');
const assert = require('node:assert/strict');
const { createWriter } = require('../electron/writer.cjs');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// A stand-in for the text field: takes characters only while its window has focus.
function field() {
  const f = { text: '', focused: true, room: Infinity };
  f.type = async (chunk) => {
    const n = f.focused ? Math.min(chunk.length, f.room) : 0;
    f.text += chunk.slice(0, n);
    return n;
  };
  return f;
}

test('types right away while the window has focus', async () => {
  const f = field();
  const w = createWriter({ type: f.type });
  await w.write('One.');
  await w.write(' Two.');
  assert.equal(f.text, 'One. Two.');
  assert.equal(await w.flush(), '');
});

test('holds text while another window is in front and types it in order on return', async () => {
  const f = field();
  const held = [];
  const w = createWriter({ type: f.type, retryMs: 5, onHeld: (h) => held.push(h) });
  await w.write('One.');
  f.focused = false;
  await w.write(' Two.');
  await w.write(' Three.');
  assert.equal(f.text, 'One.');
  f.focused = true;
  await wait(30);
  assert.equal(f.text, 'One. Two. Three.');
  assert.deepEqual(held, [true, false]);
  assert.equal(await w.flush(), '');
});

test('a phrase cut off by a window switch continues where it stopped', async () => {
  const f = field();
  const w = createWriter({ type: f.type, retryMs: 5 });
  f.room = 3;
  await w.write('Hello world');
  assert.equal(f.text.slice(0, 3), 'Hel');
  f.room = Infinity;
  await wait(30);
  assert.equal(f.text, 'Hello world');
});

test('flush returns what never got typed, and nothing is typed afterwards', async () => {
  const f = field();
  const w = createWriter({ type: f.type, retryMs: 5 });
  await w.write('One.');
  f.focused = false;
  await w.write(' Two.');
  assert.equal(await w.flush(), ' Two.');
  f.focused = true;
  await wait(30);
  assert.equal(f.text, 'One.');
});

test('stop drops held text', async () => {
  const f = field();
  const w = createWriter({ type: f.type, retryMs: 5 });
  f.focused = false;
  await w.write('One.');
  w.stop();
  f.focused = true;
  await wait(30);
  assert.equal(f.text, '');
});

test('typing errors reach the caller, and flush still returns the text', async () => {
  const w = createWriter({ type: async () => { throw new Error('typer exited'); } });
  await assert.rejects(w.write('One.'), /typer exited/);
  assert.equal(await w.flush(), 'One.');
});
