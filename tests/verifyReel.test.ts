// Checks reel authenticity verification logic and cleanup offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SAMPLE_EDITORS } from '../server/samples.ts';
import { createMemoryStore } from '../server/store.ts';
import { checkVerificationResult, verifyReelAuthenticity, type VerifyClient } from '../server/verifyReel.ts';

test('checkVerificationResult validates verified flag and note length', () => {
  assert.deepEqual(checkVerificationResult({ verified: true, note: 'Raw clips match the edited food scenes.' }), {
    verified: true,
    note: 'Raw clips match the edited food scenes.',
  });
  for (const bad of [null, {}, { verified: 'yes', note: 'ok' }, { verified: true, note: ' ' }, { verified: false, note: 'x'.repeat(161) }]) {
    assert.throws(() => checkVerificationResult(bad));
  }
});

test('verifyReelAuthenticity uploads both clips, returns status, and always cleans up', async () => {
  const removed: string[] = [];
  let uploadCount = 0;
  const client: VerifyClient = {
    async upload() {
      uploadCount += 1;
      return { name: `files/v${uploadCount}`, uri: `uri-${uploadCount}` };
    },
    async ask() {
      return JSON.stringify({ verified: true, note: 'Timeline clips match the finished reel.' });
    },
    async remove(name) {
      removed.push(name);
    },
  };

  const result = await verifyReelAuthenticity('reel.mp4', 'proof.mp4', 'timeline', client, async () => {});
  assert.equal(result.status, 'verified');
  assert.equal(result.proofType, 'timeline');
  assert.equal(result.note, 'Timeline clips match the finished reel.');
  assert.deepEqual(removed.sort(), ['files/v1', 'files/v2']);
});

test('memory store saves reel verification and exposes it in the creator feed', async () => {
  const store = createMemoryStore({ editors: SAMPLE_EDITORS.map((e) => ({ ...e })) });
  await store.addReel({
    id: 'reel-v1',
    editorId: 'sample-food',
    videoUrl: '/reels/food.mp4',
    title: 'Street food',
    analysis: null,
  });
  await store.saveReelVerification('reel-v1', {
    status: 'verified',
    proofType: 'raw_clip',
    note: 'Raw street footage matches the final cut.',
    checkedAt: '2026-12-28T10:00:00.000Z',
  });
  const feed = await store.listFeed();
  assert.equal(feed[0].verification?.status, 'verified');
});
