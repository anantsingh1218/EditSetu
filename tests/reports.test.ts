// Checks moderation report storage offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryStore } from '../server/store.ts';

test('content reports are stored with target and reporter role', async () => {
  const store = createMemoryStore();
  const saved = await store.addReport({
    targetType: 'editor',
    targetId: 'sample-food',
    reporterRole: 'creator',
    reason: 'Suspected re-uploaded reel from another channel.',
  });
  assert.equal(saved.targetId, 'sample-food');
  assert.equal((await store.listReports()).length, 1);
});
