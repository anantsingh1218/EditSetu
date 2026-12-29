// Checks open creator requirements, editor pitches, and 1-click hiring offline.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SAMPLE_EDITORS } from '../server/samples.ts';
import { createMemoryStore } from '../server/store.ts';

test('open creator requirements accept one pitch per editor and 1-click hire closes the job', async () => {
  const store = createMemoryStore({ editors: SAMPLE_EDITORS.map((e) => ({ ...e })) });
  const job = await store.addJob('creator-1', {
    transcript: 'Need a fast travel edit with smooth transitions.',
    language: 'English',
    niche: 'travel',
    styles: ['smooth transitions'],
    pacing: 'fast',
    length: '30 seconds',
    platform: 'Instagram Reels',
    deadline: '2099-01-05',
    languages: ['Hindi'],
    isOpen: true,
    budget: 2500,
  });

  const openJobs = await store.listOpenJobs();
  assert.equal(openJobs.length, 1);
  assert.equal(openJobs[0].id, job.id);
  assert.ok(!('creatorId' in openJobs[0])); // creator ID is never leaked to editors

  const pitch1 = await store.addPitch({
    jobId: job.id,
    editorId: 'sample-travel',
    editorName: 'Kabir Rathore',
    sampleReelId: 'reel-travel',
    sampleVideoUrl: '/reels/travel.mp4',
    sampleTitle: 'Slow days in India',
    proposedPrice: 2400,
    turnaroundDays: 2,
    note: 'I specialise in travel pacing and smooth transitions.',
  });
  assert.ok(typeof pitch1 === 'object');
  assert.equal(pitch1.status, 'pending');

  // Same editor cannot pitch twice for the same job.
  assert.equal(
    await store.addPitch({
      jobId: job.id,
      editorId: 'sample-travel',
      editorName: 'Kabir Rathore',
      sampleReelId: null,
      sampleVideoUrl: null,
      sampleTitle: null,
      proposedPrice: 2000,
      turnaroundDays: 2,
      note: 'Second pitch attempt',
    }),
    'already pitched',
  );

  // Another editor can pitch, and creator can decline it.
  const pitch2 = await store.addPitch({
    jobId: job.id,
    editorId: 'sample-food',
    editorName: 'Sravani Reddy',
    sampleReelId: null,
    sampleVideoUrl: null,
    sampleTitle: null,
    proposedPrice: 1800,
    turnaroundDays: 1,
    note: 'Fast turnaround guaranteed.',
  });
  assert.ok(typeof pitch2 === 'object');
  const declined = await store.declinePitch('creator-1', pitch2.id);
  assert.ok(typeof declined === 'object');
  assert.equal(declined.status, 'declined');

  // Creator hires from pitch1 -> creates an accepted brief and closes the open job.
  const hired = await store.hireFromPitch('creator-1', pitch1.id);
  assert.ok(typeof hired === 'object');
  assert.equal(hired.pitch.status, 'hired');
  assert.equal(hired.brief.status, 'accepted');
  assert.equal(hired.brief.offerPrice, 2400);
  assert.equal((await store.listOpenJobs()).length, 0);
});
