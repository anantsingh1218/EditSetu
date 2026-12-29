// Checks editor profile validation and store updates offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkEditorProfile } from '../server/editorProfile.ts';
import { SAMPLE_EDITORS } from '../server/samples.ts';
import { createMemoryStore } from '../server/store.ts';
import { checkReelTitle, isMp4 } from '../server/uploads.ts';

test('checkEditorProfile accepts valid updates and deduplicates lists', () => {
  const parsed = checkEditorProfile({
    city: '  Bengaluru ',
    languages: ['Telugu', 'telugu', 'English'],
    software: ['DaVinci Resolve', 'CapCut'],
    startingRate: 2000,
    turnaroundDays: 3,
    available: false,
  });
  assert.deepEqual(parsed, {
    city: 'Bengaluru',
    languages: ['Telugu', 'English'],
    software: ['DaVinci Resolve', 'CapCut'],
    startingRate: 2000,
    turnaroundDays: 3,
    available: false,
    upiId: null,
  });

  const withUpi = checkEditorProfile({
    city: 'Bengaluru',
    languages: ['Telugu'],
    software: [],
    startingRate: 2000,
    turnaroundDays: 3,
    available: true,
    upiId: 'meera@upi',
  });
  assert.equal(withUpi.upiId, 'meera@upi');

  const withRateCard = checkEditorProfile({
    city: 'Mumbai',
    bio: 'Fast-paced reels and YouTube edits.',
    languages: ['Hindi', 'English'],
    software: ['Premiere Pro'],
    rateCard: { shortForm: 1500, mediumVideo: 3500, longForm: null },
    turnaroundDays: 2,
    available: true,
  });
  assert.equal(withRateCard.startingRate, 1500);
  assert.equal(withRateCard.bio, 'Fast-paced reels and YouTube edits.');
  assert.deepEqual(withRateCard.rateCard, { shortForm: 1500, mediumVideo: 3500, longForm: null });

  const withStorefront = checkEditorProfile({
    city: 'Pune',
    languages: ['Hindi'],
    software: ['Premiere Pro'],
    startingRate: 1800,
    addons: [{ label: '  Express 24h delivery ', price: 500 }],
    bundles: [{ title: 'Monthly Pack', videosPerMonth: 8, price: 12000, description: '8 reels/month' }],
    turnaroundDays: 2,
    available: true,
  });
  assert.deepEqual(withStorefront.addons, [{ label: 'Express 24h delivery', price: 500 }]);
  assert.deepEqual(withStorefront.bundles, [
    { title: 'Monthly Pack', videosPerMonth: 8, price: 12000, description: '8 reels/month' },
  ]);
});

test('checkEditorProfile rejects invalid fields', () => {
  const good = {
    city: 'Hyderabad',
    languages: ['Hindi'],
    software: ['Premiere Pro'],
    startingRate: 1500,
    turnaroundDays: 2,
    available: true,
  };
  for (const bad of [
    null,
    { ...good, city: ' ' },
    { ...good, languages: [] },
    { ...good, startingRate: 0 },
    { ...good, startingRate: 12.5 },
    { ...good, turnaroundDays: 0 },
    { ...good, turnaroundDays: 90 },
    { ...good, available: 'yes' },
  ]) {
    assert.throws(() => checkEditorProfile(bad));
  }
});

test('memory store updateEditor updates fields and returns null for unknown IDs', async () => {
  const store = createMemoryStore({ editors: SAMPLE_EDITORS.map((e) => ({ ...e })) });
  const updated = await store.updateEditor('sample-food', {
    city: 'Mumbai',
    languages: ['Hindi', 'English'],
    software: ['Premiere Pro'],
    startingRate: 2200,
    turnaroundDays: 2,
    available: false,
  });
  assert.equal(updated?.city, 'Mumbai');
  assert.equal(updated?.available, false);
  assert.equal((await store.getEditor('sample-food'))?.startingRate, 2200);
  assert.equal(await store.updateEditor('nobody', {
    city: 'Pune', languages: ['Hindi'], software: [], startingRate: 1000, turnaroundDays: 1, available: true,
  }), null);
});

test('MP4 signature and reel title validation reject invalid uploads', () => {
  const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
  assert.equal(isMp4(mp4), true);
  assert.equal(isMp4(new Uint8Array([1, 2, 3, 4])), false);
  assert.equal(isMp4(new TextEncoder().encode('<html>not mp4</html>')), false);

  assert.equal(checkReelTitle('  Wedding reel  '), 'Wedding reel');
  assert.throws(() => checkReelTitle('   '));
  assert.throws(() => checkReelTitle('x'.repeat(101)));
});

test('memory store adds reels and saves background analysis and embeddings', async () => {
  const store = createMemoryStore({ editors: SAMPLE_EDITORS.map((e) => ({ ...e })) });
  await store.addReel({
    id: 'reel-new',
    editorId: 'sample-food',
    videoUrl: '/uploads/reels/reel-new.mp4',
    title: 'Cafe montage',
    analysis: null,
  });
  assert.equal((await store.listReelsByEditor('sample-food')).length, 1);

  const analysis = {
    niche: 'cafe',
    styles: ['quick cuts'],
    pacing: 'fast' as const,
    captionStyle: 'none',
    mood: 'warm',
    summary: 'Quick shots of espresso pouring.',
  };
  await store.saveReelAnalysis('reel-new', analysis, { text: Array<number>(768).fill(0.1) });

  const feed = await store.listFeed();
  assert.deepEqual(feed[0].analysis, analysis);
  assert.equal((await store.getEmbeddings())['reel-new']?.text?.length, 768);
});
