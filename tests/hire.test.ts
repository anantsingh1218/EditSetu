// Checks briefs, translations and who may send, read or answer. Nothing here calls Gemini.
import './no-network.ts';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import express from 'express';
import { createApi, setBounded } from '../server/api.ts';
import { draftBrief, plainBrief, readBrief } from '../server/brief.ts';
import { SAMPLE_EDITORS } from '../server/samples.ts';
import { createMemoryStore } from '../server/store.ts';
import { findNumbers, readTranslation, translateBrief } from '../server/translate.ts';
import { SECTIONS } from '../src/brief.ts';
import type { BriefContent, JobDetails } from '../src/types.ts';

const job: JobDetails = {
  transcript: 'मुझे street food reel चाहिए with bold captions', language: 'Hindi', niche: 'street food',
  styles: ['quick cuts', 'bold captions'], pacing: 'fast', length: '30 seconds', platform: 'Instagram Reels',
  deadline: '2099-01-05', languages: null,
};
const keys = SECTIONS.map(([key]) => key);
const fill = (text: (key: string) => string) => Object.fromEntries(keys.map((key) => [key, text(key)])) as BriefContent;
const draftWith = (goal: string, quote = '', added: string[] = []) =>
  readBrief(JSON.stringify({ ...fill(() => ''), goal: { text: goal, quote, added } }), job).goal;

test('platform, length and deadline always come from the job', () => {
  const answer = JSON.stringify(Object.fromEntries(keys.map((key) => [key, { text: 'Post it on Moj', quote: '' }])));
  const sections = readBrief(answer, job);
  assert.equal(sections.platformAndLength.text, 'Platform: Instagram Reels. Length: 30 seconds.');
  assert.equal(sections.deadline.text, '5 Jan 2099');
  const unknown = plainBrief({ ...job, platform: null, length: null, deadline: null });
  assert.equal(unknown.platformAndLength.text, 'Platform: not decided yet. Length: not decided yet.');
  assert.equal(unknown.deadline.text, 'Not decided yet');
});

test('only words that are really in the job count as said', () => {
  assert.equal(draftWith('Show street food.', 'Street food reel').isSuggested, false);
  assert.equal(draftWith('Show street food.', 'street food reel चाहिए').isSuggested, false);
  assert.equal(draftWith('Show a sunset.', 'a sunset').isSuggested, true);
  assert.equal(draftWith('Bold captions for every word.', 'bold captions', ['for every word']).isSuggested, true);
  // Every word was said, even if the model is not sure.
  assert.equal(draftWith('Use bold captions.', '', ['use']).isSuggested, false);
  assert.equal(draftWith('Start with a close-up.').isSuggested, true);
});

test('invented prices, dates and platforms are removed', () => {
  const plain = plainBrief(job).goal;
  for (const text of [
    'Worth ₹5000.', 'Pay Rs 500.', 'Ready by 3 March.', 'Ready by Friday.', 'Ready by 2099-01-01.', 'Post it on YouTube.',
  ]) {
    assert.deepEqual(draftWith(text), plain, text);
  }
  assert.equal(draftWith('It may open with food for the first 3 seconds.').text, 'It may open with food for the first 3 seconds.');
});

test('a plain brief is used when Gemini fails', async () => {
  const draft = await draftBrief(job, async () => { throw new Error('busy'); });
  assert.equal(draft.isPlain, true);
  assert.match(draft.sections.goal.text, /street food/);
  assert.equal(draft.sections.paceAndCuts.text, 'fast pace, quick cuts');
  assert.equal(draft.sections.captions.text, 'bold captions');
  assert.ok(Object.values(draft.sections).every((section) => !section.isSuggested));
});

const original: BriefContent = {
  ...fill(() => 'Fast cuts'), platformAndLength: 'Platform: Instagram Reels. Length: 30 seconds.',
  mustAvoid: '', deadline: '5 Jan 2099',
};
const telugu: BriefContent = {
  ...fill(() => 'వేగవంతమైన కట్స్'), platformAndLength: 'ప్లాట్‌ఫారమ్: Instagram Reels. నిడివి: 30 సెకన్లు.',
  mustAvoid: '', deadline: '5 Jan 2099',
};
const headings = fill(() => 'శీర్షిక');
const translate = (changes: Partial<BriefContent> = {}) =>
  readTranslation(JSON.stringify({ headings, content: { ...telugu, ...changes } }), original, 'Telugu');

test('numbers are found in Indian digits too', () => {
  assert.deepEqual(findNumbers('₹1,50,000 and 30, then ३० and ౩౦'), ['150000', '30', '30', '30']);
  assert.deepEqual(findNumbers('9:16 at 2.5'), ['2.5', '9:16']);
});

test('a translation must keep numbers, dates and app names', () => {
  assert.equal(translate().content.deadline, '5 Jan 2099');
  for (const changes of [
    { platformAndLength: 'ప్లాట్‌ఫారమ్: Instagram Reels. నిడివి: 60 సెకన్లు.' }, // another number
    { platformAndLength: 'ప్లాట్‌ఫారమ్: ఇన్‌స్టాగ్రామ్. నిడివి: 30 సెకన్లు.' }, // the app name changed
    { deadline: '5 జనవరి 2099' }, // the date changed
    { goal: 'కట్స్ 5' }, { goal: '' }, { mustAvoid: 'కొత్తది' }, { goal: 'vegavantamaina cuts' },
  ]) {
    assert.throws(() => translate(changes));
  }
});

test('a failed translation gives null', async () => {
  assert.equal(await translateBrief(original, 'Telugu', async () => 'not json'), null);
  const good = async () => JSON.stringify({ headings, content: telugu });
  assert.equal((await translateBrief(original, 'Telugu', good))?.language, 'Telugu');
});

test('setBounded keeps only the newest items up to the limit', () => {
  const cache = new Map<string, number>();
  setBounded(cache, 'a', 1, 2);
  setBounded(cache, 'b', 2, 2);
  setBounded(cache, 'a', 1, 2); // refresh "a" so "b" is now the oldest
  setBounded(cache, 'c', 3, 2);
  assert.deepEqual([...cache.keys()], ['a', 'c']);
});

// The rest goes through real HTTP calls.
let draftCalls = 0;
let translateCalls = 0;
let canTranslate = true;
const app = express();
const editors = [...SAMPLE_EDITORS, { ...SAMPLE_EDITORS[0], id: 'away', name: 'Away', available: false }];
app.use('/api', createApi(createMemoryStore({ editors }), {
  match: async () => [],
  draft: async (details) => {
    draftCalls += 1;
    return { sections: plainBrief(details), isPlain: false };
  },
  translate: async (_content, language) => {
    translateCalls += 1;
    await new Promise((resolve) => setTimeout(resolve, 50));
    return canTranslate ? { language, headings, content: telugu } : null;
  },
}));
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
after(() => server.close());

async function call(path: string, role: string, id: string, body?: object) {
  const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Role': role, 'X-User-Id': id, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
const owner = 'a'.repeat(32);
const stranger = 'b'.repeat(32);
const newJob = async () => (await call('/my/jobs', 'creator', owner, job)).body.id as string;
const request = (jobId: string, changes: object = {}) => ({
  jobId, editorId: 'sample-food', content: original, offerPrice: 1500, revisions: 2, ...changes,
});

test('only the owner can draft for an available editor, and a draft is made once for each job', async () => {
  const jobId = await newJob();
  const url = `/my/jobs/${jobId}/brief`;
  assert.equal((await call(url, 'creator', stranger, { editorId: 'sample-food' })).status, 404);
  assert.equal((await call(url, 'editor', 'sample-food', { editorId: 'sample-food' })).status, 403);
  assert.equal((await call(url, 'creator', owner, {})).status, 404);
  assert.equal((await call(url, 'creator', owner, { editorId: 'nobody' })).status, 404);
  assert.equal((await call(url, 'creator', owner, { editorId: 'away' })).status, 409);
  assert.equal(draftCalls, 0);
  await Promise.all([
    call(url, 'creator', owner, { editorId: 'sample-food' }),
    call(url, 'creator', owner, { editorId: 'sample-food' }),
  ]);
  assert.equal((await call(url, 'creator', owner, { editorId: 'sample-food' })).body.sections.deadline.text, '5 Jan 2099');
  assert.equal(draftCalls, 1);
});

test('only the owner can send, and only with a good offer', async () => {
  const jobId = await newJob();
  const send = async (changes: object, id = owner, role = 'creator') =>
    (await call('/my/requests', role, id, request(jobId, changes))).status;
  assert.equal(await send({}, stranger), 404);
  assert.equal(await send({}, 'sample-food', 'editor'), 403);
  assert.equal(await send({ editorId: 'nobody' }), 404);
  assert.equal(await send({ editorId: 'away' }), 409);
  for (const offerPrice of [undefined, 0, -5, 10.5, '1500', 1e9]) assert.equal(await send({ offerPrice }), 400);
  for (const revisions of [undefined, -1, 1.5, 21]) assert.equal(await send({ revisions }), 400);
  assert.equal(await send({ content: { ...original, goal: ' ' } }), 400);
  assert.equal(await send({ content: {} }), 400);
  assert.deepEqual((await call('/my/requests', 'creator', owner)).body, []);
});

test('a double tap sends one request', async () => {
  const jobId = await newJob();
  const before = translateCalls;
  const [first, second] = await Promise.all([
    call('/my/requests', 'creator', owner, request(jobId)),
    call('/my/requests', 'creator', owner, request(jobId)),
  ]);
  assert.deepEqual([first.status, second.status].sort(), [200, 201]);
  assert.equal(first.body.id, second.body.id);
  assert.equal(translateCalls, before + 1);
  assert.equal((await call(`/my/jobs/${jobId}/brief`, 'creator', owner, { editorId: 'sample-food' })).status, 409);
});

test('only the chosen editor can read and answer, and only once', async () => {
  const jobId = await newJob();
  const { id } = (await call('/my/requests', 'creator', owner, request(jobId))).body;
  const has = async (role: string, who: string) =>
    (await call('/my/requests', role, who)).body.find((item: { id: string }) => item.id === id);

  const seen = await has('editor', 'sample-food');
  assert.equal(seen.translation.content.deadline, '5 Jan 2099');
  assert.ok(!JSON.stringify(seen).includes(owner)); // the creator's private ID stays on the server
  assert.equal(await has('editor', 'sample-gym'), undefined);
  assert.equal(await has('creator', stranger), undefined);

  const answer = (role: string, who: string, status: string) =>
    call(`/my/requests/${id}/answer`, role, who, { status });
  assert.equal((await answer('editor', 'sample-gym', 'accepted')).status, 404);
  assert.equal((await answer('creator', owner, 'accepted')).status, 403);
  assert.equal((await answer('editor', 'sample-food', 'sent')).status, 400);
  const both = await Promise.all([
    answer('editor', 'sample-food', 'accepted'), answer('editor', 'sample-food', 'declined'),
  ]);
  assert.deepEqual(both.map((item) => item.status).sort(), [200, 409]);
  assert.equal((await has('creator', owner)).status, both[0].status === 200 ? 'accepted' : 'declined');
});

test('English editors need no translation, and a failed one still sends', async () => {
  const jobId = await newJob();
  const before = translateCalls;
  const english = await call('/my/requests', 'creator', owner, request(jobId, { editorId: 'sample-tech' }));
  assert.equal(english.body.translationStatus, 'not needed');
  assert.equal(translateCalls, before);

  canTranslate = false;
  const failed = await call('/my/requests', 'creator', owner, request(jobId));
  canTranslate = true;
  assert.equal(failed.status, 201);
  assert.equal(failed.body.translationStatus, 'failed');
  assert.deepEqual(failed.body.content, original);

  // Only the owner or chosen editor can retry a failed translation.
  const retryUrl = `/my/requests/${failed.body.id}/translate`;
  assert.equal((await call(retryUrl, 'creator', stranger, {})).status, 404);
  assert.equal((await call(retryUrl, 'editor', 'sample-gym', {})).status, 404);

  const beforeRetry = translateCalls;
  const [firstRetry, secondRetry] = await Promise.all([
    call(retryUrl, 'editor', 'sample-food', {}),
    call(retryUrl, 'creator', owner, {}),
  ]);
  assert.equal(firstRetry.status, 200);
  assert.equal(secondRetry.status, 200);
  assert.equal(firstRetry.body.translationStatus, 'ready');
  assert.equal(firstRetry.body.translation.language, 'Telugu');
  assert.equal(translateCalls, beforeRetry + 1); // concurrent retries share one Gemini call

  // Retrying again once ready returns the saved brief without calling Gemini.
  const alreadyReady = await call(retryUrl, 'editor', 'sample-food', {});
  assert.equal(alreadyReady.status, 200);
  assert.equal(alreadyReady.body.translationStatus, 'ready');
  assert.equal(translateCalls, beforeRetry + 1);
});
