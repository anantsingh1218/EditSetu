// Checks saved pitch drafts, wallet escrow hold/release, and direct UPI confirmation offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryStore } from '../server/store.ts';
import type { BriefContent } from '../src/types.ts';

const content: BriefContent = {
  goal: 'Street food reel',
  platformAndLength: 'Instagram Reels, 30s',
  opening: '',
  paceAndCuts: 'Fast',
  captions: 'Bold',
  musicAndMood: '',
  mustHave: '',
  mustAvoid: '',
  deadline: '5 Jan 2099',
};

test('pitch drafts upsert per creator+job+editor and can be deleted', async () => {
  const store = createMemoryStore();
  await store.savePitchDraft('creator-1', {
    jobId: 'job-1',
    editorId: 'editor-1',
    editorName: 'Sravani',
    content,
    offerPrice: '1500',
    revisions: '2',
    paymentMethod: 'wallet',
  });
  await store.savePitchDraft('creator-1', {
    jobId: 'job-1',
    editorId: 'editor-1',
    editorName: 'Sravani',
    content,
    offerPrice: '1800',
    revisions: '3',
    paymentMethod: 'upi',
  });

  const drafts = await store.listPitchDrafts('creator-1');
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].offerPrice, '1800');
  assert.equal(drafts[0].paymentMethod, 'upi');

  await store.deletePitchDraft('creator-1', 'job-1', 'editor-1');
  assert.deepEqual(await store.listPitchDrafts('creator-1'), []);
});

test('wallet escrow locks creator balance and releases to editor on approval', async () => {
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
    offerPrice: 2500,
    revisions: 2,
    paymentMethod: 'wallet',
    paymentStatus: 'unpaid',
  });

  // Cannot lock escrow before editor accepts.
  assert.equal(await store.holdEscrow('creator-1', brief.id), 'invalid state');

  await store.answerBrief('editor-1', brief.id, 'accepted');
  const held = await store.holdEscrow('creator-1', brief.id);
  assert.ok(typeof held === 'object');
  assert.equal(held.paymentStatus, 'escrow_held');

  const creatorWallet = await store.getWallet('creator-1', 'creator');
  assert.equal(creatorWallet.balance, 7500); // 10,000 starter - 2,500 held
  assert.equal(creatorWallet.escrowHeld, 2500);

  const released = await store.releaseEscrow(brief.id);
  assert.equal(released?.paymentStatus, 'paid');

  const editorWallet = await store.getWallet('editor-1', 'editor');
  assert.equal(editorWallet.balance, 2500);
  assert.equal(editorWallet.transactions[0]?.kind, 'escrow_release');
});

test('direct UPI reference moves brief to upi_submitted and editor confirms paid', async () => {
  const store = createMemoryStore();
  const job = await store.addJob('creator-2', {
    transcript: 'travel reel',
    language: 'English',
    niche: 'travel',
    styles: null,
    pacing: 'slow',
    length: '30 seconds',
    platform: 'Instagram Reels',
    deadline: null,
    languages: null,
  });
  const { brief } = await store.addBrief({
    jobId: job.id,
    editorId: 'editor-2',
    editorName: 'Kabir',
    content,
    translation: null,
    translationStatus: 'not needed',
    offerPrice: 3000,
    revisions: 1,
    paymentMethod: 'upi',
    paymentStatus: 'unpaid',
  });
  await store.answerBrief('editor-2', brief.id, 'accepted');

  const submitted = await store.submitUpiReference('creator-2', brief.id, '432198765432');
  assert.ok(typeof submitted === 'object');
  assert.equal(submitted.paymentStatus, 'upi_submitted');
  assert.equal(submitted.upiReference, '432198765432');

  const confirmed = await store.confirmUpiPayment('editor-2', brief.id);
  assert.ok(typeof confirmed === 'object');
  assert.equal(confirmed.paymentStatus, 'paid');
});
