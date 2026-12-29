// Checks per-request messaging storage and caller access offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryStore } from '../server/store.ts';
import type { BriefContent } from '../src/types.ts';

const content: BriefContent = {
  goal: 'Fast food reel',
  platformAndLength: 'Instagram Reels, 30s',
  opening: '',
  paceAndCuts: 'Fast',
  captions: 'Bold',
  musicAndMood: '',
  mustHave: '',
  mustAvoid: '',
  deadline: '5 Jan 2099',
};

test('messages are stored per brief in chronological order', async () => {
  const store = createMemoryStore();
  const job = await store.addJob('creator-1', {
    transcript: 'food reel',
    language: 'English',
    niche: 'food',
    styles: null,
    pacing: 'fast',
    length: '30 seconds',
    platform: 'Instagram Reels',
    deadline: null,
    languages: null,
  });
  const { brief } = await store.addBrief({
    jobId: job.id,
    editorId: 'editor-1',
    editorName: 'Sravani',
    content,
    translation: null,
    translationStatus: 'not needed',
    offerPrice: 1500,
    revisions: 2,
  });

  await store.addMessage(brief.id, 'creator', 'Here is the raw footage link.');
  await store.addMessage(brief.id, 'editor', 'Got it, starting today!');

  const list = await store.listMessages(brief.id);
  assert.equal(list.length, 2);
  assert.equal(list[0].senderRole, 'creator');
  assert.equal(list[1].senderRole, 'editor');
  assert.deepEqual(await store.listMessages('other-brief'), []);
});
