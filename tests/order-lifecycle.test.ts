// Checks at-rest chat encryption, deadline extensions, cancel+refund, and 72h auto-approval offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decryptAtRest, encryptAtRest } from '../server/crypto.ts';
import { SAMPLE_EDITORS } from '../server/samples.ts';
import { AUTO_APPROVE_MS, createMemoryStore } from '../server/store.ts';
import type { BriefContent } from '../src/types.ts';

const CONTENT: BriefContent = {
  goal: 'Fast street food reel',
  platformAndLength: 'Instagram Reels, 45s',
  opening: 'Sizzling pan shot',
  paceAndCuts: 'Fast cuts',
  captions: 'Bold yellow captions',
  musicAndMood: 'Upbeat',
  mustHave: 'Price overlay',
  mustAvoid: 'Slow intro',
  deadline: '2027-02-01',
};

test('encryptAtRest and decryptAtRest protect UTF-8 chat text when secret is set', () => {
  const secret = 'test-secret-for-encryption-at-rest';
  const plain = 'Namaste! मुझे 45s reel चाहिए ₹2,000 में।';
  const stored = encryptAtRest(plain, secret);
  assert.ok(stored.startsWith('enc:v1:'));
  assert.notEqual(stored, plain);
  assert.equal(decryptAtRest(stored, secret), plain);
  // Plaintext passthrough when secret is absent.
  assert.equal(encryptAtRest(plain, ''), plain);
  assert.equal(decryptAtRest('legacy plain message', secret), 'legacy plain message');
});

test('deadline extension request updates deadline when approved by creator', async () => {
  const store = createMemoryStore({ editors: SAMPLE_EDITORS.map((e) => ({ ...e })) });
  const creatorId = 'a'.repeat(32);
  const job = await store.addJob(creatorId, {
    transcript: 'Food reel',
    language: 'English',
    niche: 'food',
    styles: null,
    pacing: null,
    length: '45s',
    platform: 'Instagram Reels',
    deadline: '2027-02-01',
    languages: ['Hindi'],
  });
  const { brief } = await store.addBrief({
    jobId: job.id,
    editorId: 'sample-food',
    editorName: 'Sravani Reddy',
    content: CONTENT,
    offerPrice: 2000,
    revisions: 3,
    translation: null,
    translationStatus: 'not needed',
    paymentMethod: 'wallet',
    paymentStatus: 'unpaid',
  });
  await store.answerBrief('sample-food', brief.id, 'accepted');

  const requested = await store.requestDeadlineExtension('sample-food', brief.id, '2027-02-05', 'Extra color pass');
  assert.notEqual(requested, 'not found');
  assert.notEqual(requested, 'invalid state');
  assert.equal(typeof requested === 'object' && requested.extensionRequest?.status, 'pending');

  const approved = await store.answerDeadlineExtension(creatorId, brief.id, 'approved');
  assert.ok(typeof approved === 'object');
  assert.equal(approved.deadlineDate, '2027-02-05');
  assert.equal(approved.content.deadline, '2027-02-05');
});

test('cancelling an active funded order refunds creator wallet automatically', async () => {
  const store = createMemoryStore({ editors: SAMPLE_EDITORS.map((e) => ({ ...e })) });
  const creatorId = 'b'.repeat(32);
  const job = await store.addJob(creatorId, {
    transcript: 'Travel reel',
    language: 'English',
    niche: 'travel',
    styles: null,
    pacing: null,
    length: '60s',
    platform: 'Instagram Reels',
    deadline: '2027-02-01',
    languages: ['Hindi'],
  });
  const { brief } = await store.addBrief({
    jobId: job.id,
    editorId: 'sample-travel',
    editorName: 'Kabir Rathore',
    content: CONTENT,
    offerPrice: 3000,
    revisions: 3,
    translation: null,
    translationStatus: 'not needed',
    paymentMethod: 'wallet',
    paymentStatus: 'unpaid',
  });
  await store.answerBrief('sample-travel', brief.id, 'accepted');
  await store.holdEscrow(creatorId, brief.id);
  assert.equal((await store.getWallet(creatorId, 'creator')).balance, 7000);

  const cancelled = await store.cancelBriefWithRefund(creatorId, brief.id);
  assert.ok(typeof cancelled === 'object');
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.paymentStatus, 'refunded');
  assert.equal((await store.getWallet(creatorId, 'creator')).balance, 10000);
});

test('autoApproveStaleDeliveries approves and pays editor after 72 hours of no response', async () => {
  const store = createMemoryStore({ editors: SAMPLE_EDITORS.map((e) => ({ ...e })) });
  const creatorId = 'c'.repeat(32);
  const job = await store.addJob(creatorId, {
    transcript: 'Gym reel',
    language: 'English',
    niche: 'gym',
    styles: null,
    pacing: null,
    length: '30s',
    platform: 'Instagram Reels',
    deadline: '2027-02-01',
    languages: ['Hindi'],
  });
  const { brief } = await store.addBrief({
    jobId: job.id,
    editorId: 'sample-gym',
    editorName: 'Rohan Kulkarni',
    content: CONTENT,
    offerPrice: 2500,
    revisions: 3,
    translation: null,
    translationStatus: 'not needed',
    paymentMethod: 'wallet',
    paymentStatus: 'unpaid',
  });
  await store.answerBrief('sample-gym', brief.id, 'accepted');
  await store.holdEscrow(creatorId, brief.id);
  const delivery = await store.addDelivery(brief.id, 'del-1', '/api/my/requests/x/deliveries/del-1/video', 'First cut');

  // Before 72h: nothing changes.
  const tooEarly = await store.autoApproveStaleDeliveries(brief.id, Date.parse(delivery.createdAt) + AUTO_APPROVE_MS - 1000);
  assert.equal(tooEarly, false);
  assert.equal((await store.getWallet('sample-gym', 'editor')).balance, 0);

  // At 72h+: auto-approves and pays editor!
  const triggered = await store.autoApproveStaleDeliveries(brief.id, Date.parse(delivery.createdAt) + AUTO_APPROVE_MS + 1000);
  assert.equal(triggered, true);
  assert.equal((await store.listDeliveries(brief.id))[0].status, 'approved');
  assert.equal((await store.getWallet('sample-gym', 'editor')).balance, 2500);
});

test('timestamped delivery comments sort by timecode and toggle resolved state', async () => {
  const store = createMemoryStore({ editors: SAMPLE_EDITORS.map((e) => ({ ...e })) });
  const creatorId = 'd'.repeat(32);
  const job = await store.addJob(creatorId, {
    transcript: 'Tech review',
    language: 'English',
    niche: 'tech',
    styles: null,
    pacing: null,
    length: '60s',
    platform: 'YouTube Shorts',
    deadline: '2027-02-01',
    languages: ['English'],
  });
  const { brief } = await store.addBrief({
    jobId: job.id,
    editorId: 'sample-tech',
    editorName: 'Meera Iyer',
    content: CONTENT,
    offerPrice: 2500,
    revisions: 3,
    translation: null,
    translationStatus: 'not needed',
    paymentMethod: 'wallet',
    paymentStatus: 'unpaid',
  });
  await store.answerBrief('sample-tech', brief.id, 'accepted');
  await store.addDelivery(brief.id, 'del-ts', '/api/my/requests/x/deliveries/del-ts/video', 'v1');

  const c2 = await store.addDeliveryComment(brief.id, 'del-ts', 'creator', 29.4, 'Swap B-roll here');
  const c1 = await store.addDeliveryComment(brief.id, 'del-ts', 'creator', 4.2, 'Make caption yellow');
  assert.ok(typeof c1 === 'object' && typeof c2 === 'object');

  const list = await store.listDeliveries(brief.id);
  assert.equal(list[0].comments?.length, 2);
  assert.equal(list[0].comments?.[0].timestampSeconds, 4.2);
  assert.equal(list[0].comments?.[1].timestampSeconds, 29.4);

  const resolved = await store.toggleDeliveryCommentResolved(brief.id, 'del-ts', c1.id, true);
  assert.ok(typeof resolved === 'object');
  assert.equal(resolved.resolved, true);
});
