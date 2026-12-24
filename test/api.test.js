import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../server.js';

const dir = mkdtempSync(join(tmpdir(), 'elist-'));
const dbFile = join(dir, 'test.db');
let server, base;

const start = () => new Promise((resolve) => {
  server = createServer({ dbFile });
  server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
});
const stop = () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
const call = async (method, path, body) => {
  const res = await fetch(base + path, { method, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
let n = 0;
const uid = () => `test-id-${String(++n).padStart(12, '0')}`;
const newJob = async () => {
  const { body } = await call('POST', '/api/jobs', { requestId: uid(), name: 'Test home' });
  const my = `/api/my/${body.ownerToken}`;
  const { shareLink } = (await call('GET', my)).body;
  return { my, shareLink, list: `/api/list/${shareLink.split('/').pop()}`, ownerToken: body.ownerToken };
};
const item = (over = {}) => ({ type: 'Switches', product: 'Switch', qty: 5, unit: 'pieces', ...over });

before(start);
after(async () => { await stop(); rmSync(dir, { recursive: true }); });

test('repeating a create request does not make a second list', async () => {
  const body = { requestId: uid(), name: 'Home' };
  const a = await call('POST', '/api/jobs', body);
  const b = await call('POST', '/api/jobs', body);
  assert.equal(a.body.ownerToken, b.body.ownerToken);
});

test('share link is never localhost and never reveals the owner token', async () => {
  const j = await newJob();
  assert.doesNotMatch(j.shareLink, /localhost|127\.0\.0\.1/);
  const { body } = await call('GET', j.list);
  assert.ok(!JSON.stringify(body).includes(j.ownerToken));
  assert.equal((await call('GET', `/api/my/${j.list.split('/').pop()}`)).status, 404);
});

test('repeating a save does not duplicate the product', async () => {
  const j = await newJob();
  const id = uid();
  await call('PUT', `${j.list}/items/${id}`, item());
  const { body } = await call('PUT', `${j.list}/items/${id}`, item());
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0].rev, 1);
});

test('quantities are checked', async () => {
  const j = await newJob();
  const put = (over) => call('PUT', `${j.list}/items/${uid()}`, item(over));
  for (const over of [{ qty: 0 }, { qty: -1 }, { qty: '5' }, { qty: 2.5 }, { qty: 0.0001, unit: 'kg' }, { product: ' ' }, { unit: '' }]) {
    assert.equal((await put(over)).status, 400, JSON.stringify(over));
  }
  assert.equal((await put({ qty: 2.5, unit: 'kg' })).status, 200);
});

test('remove, undo, send, buy and lock', async () => {
  const j = await newJob();
  const id = uid();
  assert.equal((await call('POST', `${j.list}/send`, {})).status, 400);
  await call('PUT', `${j.list}/items/${id}`, item());
  assert.equal((await call('DELETE', `${j.list}/items/${id}`)).body.items.length, 0);
  const restored = (await call('PUT', `${j.list}/items/${id}`, item())).body.items[0];
  assert.equal((await call('POST', `${j.my}/bought`, { items: [restored], bought: true })).status, 409);
  const sent = (await call('POST', `${j.list}/send`, { name: 'Ravi' })).body;
  assert.equal(sent.items[0].changed, false);
  await new Promise((r) => setTimeout(r, 5));

  const changed = (await call('PUT', `${j.list}/items/${id}`, item({ qty: 8 }))).body;
  assert.ok(changed.changedAt);
  assert.equal(changed.items[0].changed, true);
  assert.equal((await call('POST', `${j.my}/bought`, { items: [restored], bought: true })).status, 409);
  assert.equal((await call('POST', `${j.my}/bought`, { items: changed.items, bought: true })).status, 200);
  assert.equal((await call('PUT', `${j.list}/items/${id}`, item({ qty: 9 }))).status, 409);
  assert.equal((await call('DELETE', `${j.list}/items/${id}`)).status, 409);
});

test('lists survive a restart', async () => {
  const j = await newJob();
  await call('PUT', `${j.list}/items/${uid()}`, item({ product: 'My own switch' }));
  await stop();
  await start();
  assert.equal((await call('GET', j.my)).body.items[0].product, 'My own switch');
});
