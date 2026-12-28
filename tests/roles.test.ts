// Checks the role rules through real HTTP calls. This data exists only in tests.
import './no-network.ts';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import express from 'express';
import { createApi } from '../server/api.ts';
import { createMemoryStore } from '../server/store.ts';
import type { Brief, Editor, Job, Reel } from '../src/types.ts';

const creatorA = 'a'.repeat(32);
const creatorB = 'b'.repeat(32);

const editor = (id: string): Editor => ({
  id, name: `Name ${id}`, city: 'Pune', languages: ['Hindi'], software: ['Premiere Pro'],
  startingRate: 1000, turnaroundDays: 2, available: true, isSample: true,
});
const reel = (id: string, editorId: string): Reel => ({ id, editorId, videoUrl: '/x.mp4', title: id, analysis: null });
const job = (id: string): Job => ({
  id, transcript: 'test', language: 'English', niche: 'food', styles: [], pacing: 'fast', length: '30 seconds',
  platform: 'Instagram', deadline: '2027-01-31', languages: ['Hindi'],
});
const brief = (id: string, jobId: string, editorId: string): Brief => ({
  id, jobId, editorId, editorName: `Name ${editorId}`, content: {} as Brief['content'],
  translation: null, translationStatus: 'not needed', offerPrice: 1000, revisions: 1, status: 'sent',
});

const app = express();
app.use('/api', createApi(createMemoryStore({
  editors: [editor('e1'), editor('e2')],
  reels: [reel('r1', 'e1'), reel('r2', 'e2')],
  jobs: [{ creatorId: creatorA, job: job('j1') }, { creatorId: creatorB, job: job('j2') }],
  briefs: [brief('b1', 'j1', 'e1'), brief('b2', 'j2', 'e2')],
})));
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
after(() => server.close());

async function get(path: string, role?: string, id?: string) {
  const headers: Record<string, string> = {};
  if (role) headers['X-Role'] = role;
  if (id) headers['X-User-Id'] = id;
  const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api${path}`, { headers });
  return { status: response.status, body: await response.json() };
}
const ids = (body: { id: string }[]) => body.map((item) => item.id);

test('health and the picker are open, and the picker shows only id and name', async () => {
  assert.deepEqual(await get('/health'), { status: 200, body: { status: 'ok' } });
  assert.deepEqual((await get('/acting-editors')).body, [
    { id: 'e1', name: 'Name e1' }, { id: 'e2', name: 'Name e2' },
  ]);
});

test('callers without a valid role and ID are refused', async () => {
  for (const path of ['/feed', '/my/reels', '/my/jobs', '/my/requests', '/editors/e1']) {
    assert.equal((await get(path)).status, 401);
    assert.equal((await get(path, 'admin', creatorA)).status, 401);
    assert.equal((await get(path, 'creator', 'e1')).status, 401);
    assert.equal((await get(path, 'editor', 'unknown')).status, 401);
  }
});

test('only creators see the feed', async () => {
  const { body } = await get('/feed', 'creator', creatorA);
  assert.deepEqual(ids(body), ['r1', 'r2']);
  assert.deepEqual(body[1].editor, editor('e2')); // each reel comes with its own editor
  assert.equal((await get('/feed', 'editor', 'e1')).status, 403);
});

test('editors see only their own reels', async () => {
  assert.deepEqual(ids((await get('/my/reels', 'editor', 'e1')).body), ['r1']);
  assert.equal((await get('/my/reels', 'creator', creatorA)).status, 403);
});

test('creators see only their own jobs, without the owner ID', async () => {
  const { body } = await get('/my/jobs', 'creator', creatorA);
  assert.deepEqual(ids(body), ['j1']);
  assert.ok(!JSON.stringify(body).includes(creatorA));
  assert.equal((await get('/my/jobs', 'editor', 'e1')).status, 403);
});

test('requests are kept separate for each creator and editor', async () => {
  assert.deepEqual(ids((await get('/my/requests', 'creator', creatorA)).body), ['b1']);
  assert.deepEqual(ids((await get('/my/requests', 'creator', creatorB)).body), ['b2']);
  assert.deepEqual(ids((await get('/my/requests', 'editor', 'e1')).body), ['b1']);
  assert.deepEqual(ids((await get('/my/requests', 'editor', 'e2')).body), ['b2']);
});

test('creators open any profile, editors only their own', async () => {
  assert.equal((await get('/editors/e2', 'creator', creatorA)).body.id, 'e2');
  assert.equal((await get('/editors/missing', 'creator', creatorA)).status, 404);
  assert.equal((await get('/editors/e1', 'editor', 'e1')).body.id, 'e1');
  assert.equal((await get('/editors/e2', 'editor', 'e1')).status, 403);
});
