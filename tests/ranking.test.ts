// Checks ranking, reasons and who may use a job. Stand-ins replace Gemini in every test.
import './no-network.ts';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { createApi } from '../server/api.ts';
import { formatAnalysis, formatJob, loadEmbeddings, saveEmbeddings, type SavedEmbeddings } from '../server/embeddings.ts';
import { matchJob, plainReason, readReasons, type MatchClient } from '../server/matchJob.ts';
import { cosineSimilarity, findShared, normalise, rankReels } from '../server/ranking.ts';
import { createMemoryStore } from '../server/store.ts';
import type { Editor, FeedReel, JobDetails, Pacing } from '../src/types.ts';

function makeReel(id: string, niche: string, pacing: Pacing, styles: string[], editor: Partial<Editor> = {}): FeedReel {
  return {
    id, editorId: `editor-${id}`, videoUrl: '/x.mp4', title: id,
    analysis: { niche, styles, pacing, captionStyle: 'none', mood: 'calm', summary: `A reel about ${niche}.` },
    editor: {
      id: `editor-${id}`, name: id, city: 'Pune', languages: ['Hindi'], software: [], startingRate: 1,
      turnaroundDays: 1, available: true, isSample: true, ...editor,
    },
  };
}
const food = makeReel('food', 'street food', 'fast', ['bold captions', 'quick cuts']);
const travel = makeReel('travel', 'travel', 'slow', ['soft fades'], { languages: ['English'] });
const gym = makeReel('gym', 'fitness', 'fast', ['one-word captions', 'quick cuts']);
const reels = [travel, gym, food];

const job: JobDetails = {
  transcript: 'a fast food reel', language: 'English', niche: 'food', styles: ['fast cuts'], pacing: 'fast',
  length: null, platform: null, deadline: null, languages: null,
};
const ids = (items: { id: string }[]) => items.map((item) => item.id);

// A 768-number embedding that points in a chosen direction.
const point = (x: number, y: number) => [x, y, ...Array<number>(766).fill(0)];
const embeddings: SavedEmbeddings = {
  food: { video: point(1, 0.1), text: point(1, 0) },
  gym: { video: point(1, 0.5), text: point(1, 1) },
  travel: { video: point(0, 1), text: point(0, 1) },
};
const goodReasons = (changes: object = {}) => async (input: string) =>
  JSON.stringify({
    reels: JSON.parse(input).reels.map(({ id, analysis }: { id: string; analysis: { niche: string } }) => ({
      id, reason: `This shows ${analysis.niche} editing.`, fits: id === 'food', ...changes,
    })),
  });
const client: MatchClient = { embedJob: async () => point(1, 0), askReasons: goodReasons() };
const broken = async () => { throw new Error('busy'); };

test('texts use the documented query and document formats', () => {
  assert.equal(
    formatJob(job),
    'task: search result | query: Topic: food. Styles: fast cuts. Pace: fast. a fast food reel',
  );
  assert.match(formatAnalysis('Street food', food.analysis!), /^title: Street food \| text: Topic: street food\. /);
});

test('similarity and normalising work', () => {
  assert.equal(cosineSimilarity([1, 0], [2, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([0, 0], [0, 1]), 0);
  assert.deepEqual(normalise([0.2, 0.4, 0.3].map((n) => n * 10)).map((n) => Math.round(n * 10) / 10), [0, 1, 0.5]);
  assert.deepEqual(normalise([0.5, 0.5]), [0, 0]);
  assert.deepEqual(normalise([null, 1, 3]), [0, 0, 1]);
  assert.deepEqual(normalise([null, null]), [0, 0]);
});

test('video and text count equally, even when their ranges differ', () => {
  const two = [food, gym];
  // Video prefers gym by a lot, text prefers food by a little. Each is stretched to 0..1, so it is a tie.
  const saved = {
    food: { video: point(0, 1), text: point(1, 0) },
    gym: { video: point(1, 0), text: point(1, 0.1) },
  };
  assert.deepEqual(ids(rankReels(job, two, saved, point(1, 0))), ['food', 'gym']); // a tie keeps the order
  assert.deepEqual(ids(rankReels(job, [gym, food], saved, point(1, 0))), ['gym', 'food']);
});

test('language comes before the score, and unavailable editors go last', () => {
  assert.deepEqual(ids(rankReels(job, reels, embeddings, point(1, 0))), ['food', 'gym', 'travel']);
  assert.deepEqual(
    ids(rankReels({ ...job, languages: ['english'] }, reels, embeddings, point(1, 0))),
    ['travel', 'food', 'gym'],
  );
  const away = { ...food, editor: { ...food.editor, available: false, languages: ['English'] } };
  assert.deepEqual(
    ids(rankReels({ ...job, languages: ['English'] }, [away, gym, travel], embeddings, point(1, 0))),
    ['travel', 'gym', 'food'],
  );
});

test('shared topic, pace and styles are found', () => {
  assert.deepEqual(findShared(job, food), { topic: true, pace: true, styles: ['quick cuts'] });
  assert.deepEqual(findShared(job, travel), { topic: false, pace: false, styles: [] });
  assert.equal(findShared({ ...job, niche: 'video reel' }, food).topic, false); // empty words do not count
  assert.deepEqual(plainReason(job, food), { reason: 'Matches your job on topic, fast pace and quick cuts.', fits: true });
  assert.equal(plainReason(job, travel).fits, false);
});

test('reasons are checked', async () => {
  const top = [food, gym];
  const input = JSON.stringify({ reels: top });
  assert.equal(readReasons(await goodReasons()(input), top)[0].fits, true);
  for (const changes of [
    { reason: '' }, { reason: 'food '.repeat(21) }, { reason: 'A 90% match for street food and fitness' },
    { reason: 'Simply the best choice' }, { fits: 'yes' }, { id: 'other' },
  ]) {
    const answer = await goodReasons(changes)(input);
    assert.throws(() => readReasons(answer, top));
  }
  assert.throws(() => readReasons('not json', top));
  assert.throws(() => readReasons('{"reels":[]}', top));
});

test('the first reel is the best match only when it really fits', async () => {
  const result = await matchJob(job, reels, embeddings, client);
  assert.deepEqual(result.map((item) => item.reelId), ['food', 'gym', 'travel']);
  assert.deepEqual(result.map((item) => item.match.label), ['Best match', null, null]);
  assert.equal(result[0].match.reason, 'This shows street food editing.');
  assert.equal(result[0].match.isBasic, false);

  const poor = await matchJob(job, reels, embeddings, { ...client, askReasons: goodReasons({ fits: false }) });
  assert.equal(poor[0].match.label, 'Closest match');
});

test('only the top 3 get a reason', async () => {
  const fourth = makeReel('tech', 'technology', 'medium', ['small labels'], { available: false });
  const result = await matchJob(job, [fourth, ...reels], embeddings, client);
  assert.deepEqual(result.map((item) => item.match.reason !== null), [true, true, true, false]);
});

test('each Gemini step has a simple replacement', async () => {
  const noReasons = await matchJob(job, reels, embeddings, { ...client, askReasons: broken });
  assert.equal(noReasons[0].match.reason, 'Matches your job on topic, fast pace and quick cuts.');
  assert.equal(noReasons[0].match.isBasic, false);

  const nothing = await matchJob(job, reels, embeddings, { embedJob: broken, askReasons: broken });
  assert.deepEqual(nothing.map((item) => item.reelId), ['food', 'gym', 'travel']);
  assert.equal(nothing[0].match.isBasic, true);

  // Without saved embeddings there is nothing to compare, so the job is not embedded.
  const missing = await matchJob(job, reels, {}, client);
  assert.equal(missing[0].match.isBasic, true);
});

test('embeddings are saved and loaded, and a wrong size is refused', async () => {
  const file = path.join(await mkdtemp(path.join(tmpdir(), 'editsetu-')), 'embeddings.json');
  assert.deepEqual(await loadEmbeddings(file), {});
  await saveEmbeddings(embeddings, file);
  assert.deepEqual(await loadEmbeddings(file), embeddings);
  await writeFile(file, '{"food":{"video":[1,2]}}');
  await assert.rejects(loadEmbeddings(file));
});

test('only the owner of a job can order the feed with it', async (t) => {
  let matches = 0;
  const app = express();
  const store = createMemoryStore({ editors: reels.map((reel) => reel.editor), reels, embeddings });
  app.use('/api', createApi(store, {
    match: async (...input) => {
      matches += 1;
      return matchJob(input[0], input[1], input[2], client);
    },
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());

  const call = async (url: string, role: string, id: string, body?: object) => {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api${url}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Role': role, 'X-User-Id': id, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const owner = 'a'.repeat(32);
  const saved = await call('/my/jobs', 'creator', owner, job);
  assert.equal(saved.status, 201);
  assert.equal(saved.body.match, undefined);
  const url = `/feed?job=${saved.body.id}`;

  const ranked = await call(url, 'creator', owner);
  assert.deepEqual(ids(ranked.body), ['food', 'gym', 'travel']);
  assert.equal(ranked.body[0].match.label, 'Best match');
  assert.ok(!JSON.stringify(ranked.body).includes('video":[')); // embeddings stay on the server
  await call(url, 'creator', owner);
  assert.equal(matches, 1); // opening the feed again does not rank again

  assert.equal((await call(url, 'creator', 'b'.repeat(32))).status, 404);
  assert.equal((await call(url, 'editor', 'editor-food')).status, 403);
  assert.equal((await call('/feed?job=unknown', 'creator', owner)).status, 404);
  assert.deepEqual(ids((await call('/feed', 'creator', owner)).body), ['travel', 'gym', 'food']);
});
