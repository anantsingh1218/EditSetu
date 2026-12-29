// Checks draft video delivery versioning and revision limit enforcement offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryStore } from '../server/store.ts';

test('deliveries increment versions and enforce the agreed revision limit', async () => {
  const store = createMemoryStore();
  const d1 = await store.addDelivery('brief-1', 'del-1', '/uploads/deliveries/del-1.mp4', 'First cut');
  assert.equal(d1.version, 1);
  assert.equal(d1.status, 'submitted');

  // First revision succeeds when maxRevisions is 1.
  const rev1 = await store.reviewDelivery('brief-1', 'del-1', 'revision_requested', 'Make intro faster', 1);
  assert.ok(typeof rev1 === 'object');
  assert.equal(rev1.status, 'revision_requested');
  assert.equal(rev1.revisionNote, 'Make intro faster');

  // Reviewing the same draft twice is blocked.
  assert.equal(
    await store.reviewDelivery('brief-1', 'del-1', 'approved', null, 1),
    'already reviewed',
  );

  // Second draft gets version 2; requesting another revision is blocked (limit reached).
  const d2 = await store.addDelivery('brief-1', 'del-2', '/uploads/deliveries/del-2.mp4', 'Faster intro');
  assert.equal(d2.version, 2);
  assert.equal(
    await store.reviewDelivery('brief-1', 'del-2', 'revision_requested', 'One more tweak', 1),
    'no revisions left',
  );

  // Creator can still approve v2.
  const approved = await store.reviewDelivery('brief-1', 'del-2', 'approved', null, 1);
  assert.ok(typeof approved === 'object');
  assert.equal(approved.status, 'approved');
  assert.equal((await store.listDeliveries('brief-1')).length, 2);
});
