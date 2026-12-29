// Checks verified review storage and one-review-per-brief enforcement offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryStore } from '../server/store.ts';

test('one review is allowed per brief and reviews are listed per editor', async () => {
  const store = createMemoryStore();
  const first = await store.addReview({
    briefId: 'brief-1',
    editorId: 'sample-food',
    rating: 5,
    comment: 'Super fast turnaround and sharp captions.',
  });
  assert.ok(typeof first === 'object');
  assert.equal(first.rating, 5);

  // Duplicate review for the same brief is blocked.
  assert.equal(
    await store.addReview({ briefId: 'brief-1', editorId: 'sample-food', rating: 1, comment: 'Spam' }),
    'already reviewed',
  );

  await store.addReview({ briefId: 'brief-2', editorId: 'sample-food', rating: 4, comment: 'Great work.' });

  const found = await store.findReviewByBrief('brief-1');
  assert.equal(found?.rating, 5);
  assert.equal(await store.findReviewByBrief('brief-unknown'), null);

  const editorReviews = await store.listReviewsByEditor('sample-food');
  assert.equal(editorReviews.length, 2);
});
