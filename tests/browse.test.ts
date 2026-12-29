// Checks the style chips and editor cards on Home.
import './no-network.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  filterEdits,
  getPosterUrl,
  getStyles,
  listLanguages,
  listSoftware,
  listStyles,
  pickOnePerEditor,
} from '../src/browse.ts';
import { creatorScreenUrl, editorTabUrl, readCreatorScreen, readEditorTab } from '../src/navigation.ts';
import type { FeedReel, ReelAnalysis } from '../src/types.ts';

const analysis: ReelAnalysis = {
  niche: 'Travel', styles: ['Bold captions'], pacing: 'slow', captionStyle: 'white text', mood: 'calm', summary: '',
};

test('chips come only from the saved analysis', () => {
  assert.deepEqual(getStyles({ analysis }), ['travel', 'slow pace', 'bold captions']);
  assert.deepEqual(getStyles({ analysis: { ...analysis, pacing: 'unclear' } }), ['travel', 'bold captions']);
  assert.deepEqual(getStyles({ analysis: null }), []);
});

test('each chip appears once, and shared ones come first', () => {
  const gym = { ...analysis, niche: 'gym', pacing: 'fast' as const, styles: ['bold captions', 'Bold Captions'] };
  assert.deepEqual(listStyles([{ analysis }, { analysis: gym }, { analysis: null }]), [
    'bold captions', 'travel', 'slow pace', 'gym', 'fast pace',
  ]);
});

test('an editor with two reels gets one card', () => {
  const reels = [['1', 'a'], ['2', 'b'], ['3', 'a']].map(([id, editorId]) => ({ id, editorId }) as FeedReel);
  assert.deepEqual(pickOnePerEditor(reels).map((reel) => reel.id), ['1', '2']);
});

test('poster URLs match the saved reel paths', () => {
  assert.equal(getPosterUrl('/reels/food.mp4'), '/reels/food.jpg');
});

test('creator screens and editor tabs round-trip through URL query params', () => {
  assert.equal(creatorScreenUrl({}), '/');
  assert.deepEqual(readCreatorScreen('', null), {});

  const styledExplore = creatorScreenUrl({ style: 'bold captions' });
  assert.equal(styledExplore, '/?style=bold+captions');
  assert.deepEqual(readCreatorScreen(styledExplore.slice(1), null), { style: 'bold captions' });

  const swipe = creatorScreenUrl({ view: 'swipe', style: 'bold captions' });
  assert.equal(swipe, '/?view=swipe&style=bold+captions');
  assert.deepEqual(readCreatorScreen(swipe.slice(1), null), { view: 'swipe', style: 'bold captions' });

  const requestDetail = creatorScreenUrl({ requests: true, requestId: 'brief-42' });
  assert.equal(requestDetail, '/?screen=requests&id=brief-42');
  assert.deepEqual(readCreatorScreen(requestDetail.slice(1), null), { requests: true, requestId: 'brief-42' });

  const profile = creatorScreenUrl({ editorId: 'sample-food' });
  assert.equal(profile, '/?screen=editor&editor=sample-food');
  assert.deepEqual(readCreatorScreen(profile.slice(1), null), { editorId: 'sample-food' });

  const hire = creatorScreenUrl({ hire: 'sample-tech' });
  assert.equal(hire, '/?screen=hire&editor=sample-tech');
  assert.deepEqual(readCreatorScreen(hire.slice(1), null), { hire: 'sample-tech' });

  const jobUrl = creatorScreenUrl({ job: true, hireAfter: 'sample-gym', text: 'example' });
  assert.equal(jobUrl, '/?screen=job&hireAfter=sample-gym');
  assert.deepEqual(readCreatorScreen(jobUrl.slice(1), { text: 'example' }), {
    job: true, hireAfter: 'sample-gym', text: 'example',
  });

  assert.equal(editorTabUrl(0), '/');
  assert.equal(editorTabUrl(1), '/?tab=edits');
  assert.equal(readEditorTab('?tab=reels'), 1);
  assert.equal(readEditorTab('?tab=requests'), 2);
  assert.equal(readEditorTab('?tab=unknown'), 0);
});

test('multi-filter helpers filter by language, software, budget, and availability', () => {
  const sample: FeedReel[] = [
    {
      id: '1', editorId: 'e1', videoUrl: '/reels/food.mp4', title: 'Food', analysis,
      editor: {
        id: 'e1', name: 'Sravani', city: 'Hyderabad', languages: ['Telugu', 'Hindi'],
        software: ['CapCut', 'Premiere Pro'], startingRate: 1200, turnaroundDays: 1, available: true, isSample: true,
      },
    },
    {
      id: '2', editorId: 'e2', videoUrl: '/reels/travel.mp4', title: 'Travel', analysis,
      editor: {
        id: 'e2', name: 'Kabir', city: 'Jaipur', languages: ['Hindi', 'English'],
        software: ['DaVinci Resolve'], startingRate: 3500, turnaroundDays: 5, available: false, isSample: true,
      },
    },
  ];
  assert.deepEqual(listLanguages(sample), ['Hindi', 'English', 'Telugu']);
  assert.deepEqual(listSoftware(sample), ['CapCut', 'DaVinci Resolve', 'Premiere Pro']);
  assert.deepEqual(filterEdits(sample, { language: 'Telugu' }).map((r) => r.id), ['1']);
  assert.deepEqual(filterEdits(sample, { software: 'DaVinci Resolve' }).map((r) => r.id), ['2']);
  assert.deepEqual(filterEdits(sample, { maxBudget: 1500 }).map((r) => r.id), ['1']);
  assert.deepEqual(filterEdits(sample, { availableOnly: true }).map((r) => r.id), ['1']);
});
