// Checks the job flow on the server. A stand-in replaces Gemini in every test.
import './no-network.ts';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, beforeEach, test } from 'node:test';
import express from 'express';
import { createApi } from '../server/api.ts';
import { buildInstructions, describeJob, readAnswer, type JobSource } from '../server/describeJob.ts';
import { checkJobDetails } from '../server/jobs.ts';
import { SAMPLE_EDITORS } from '../server/samples.ts';
import { createMemoryStore } from '../server/store.ts';
import { addDays, isDate, todayInIndia } from '../src/dates.ts';
import type { JobDescription } from '../src/types.ts';
import { MAX_SECONDS, SAMPLE_RATE, encodeWav, isSilent, readWav } from '../src/wav.ts';

const today = todayInIndia();
const texts = {
  askLength: 'a', askPlatform: 'b', askDeadline: 'c', seconds15: 'd', seconds30: 'e',
  seconds60: 'f', tomorrow: 'g', inThreeDays: 'h', inOneWeek: 'i', orType: 'k', orPickDate: 'l', next: 'm', skip: 'j',
};
const details = {
  transcript: 'मुझे food reel चाहिए', language: 'Hindi', niche: 'food', styles: null, pacing: null,
  length: null, platform: null, deadline: null, languages: null,
};
const answer = (changes: object = {}) => JSON.stringify({ ...details, texts, ...changes });

const tone = (seconds: number, volume = 0.3) =>
  Float32Array.from({ length: Math.round(seconds * SAMPLE_RATE) }, (_, i) => volume * Math.sin(i / 10));

test('WAV files can be written, read and checked', () => {
  const wav = encodeWav(tone(1));
  assert.equal(readWav(wav)?.length, SAMPLE_RATE);
  assert.equal(readWav(new Uint8Array(100)), null);
  assert.equal(readWav(wav.subarray(0, 1000)), null); // cut short, so the stated length is false
  const stereo = encodeWav(tone(1));
  stereo[22] = 2;
  assert.equal(readWav(stereo), null);
});

test('silence is told apart from sound', () => {
  assert.equal(isSilent(new Float32Array(SAMPLE_RATE)), true);
  assert.equal(isSilent(tone(2, 0.002)), true); // faint background noise
  assert.equal(isSilent(tone(1)), false);
});

test('dates use the calendar in India', () => {
  assert.equal(todayInIndia(new Date('2026-12-31T19:00:00Z')), '2027-01-01'); // already past midnight in India
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(isDate('2027-02-31'), false);
  const instructions = buildInstructions('2026-12-28');
  assert.match(instructions, /Today: Monday 2026-12-28/);
  assert.match(instructions, /In 4 days: Friday 2027-01-01/);
});

test('job details are checked, and unknown fields are dropped', () => {
  assert.deepEqual(checkJobDetails({ ...details, extra: 1 }), details);
  assert.equal(checkJobDetails({ ...details, niche: ' ', styles: [] }).styles, null);
  for (const bad of [
    null, {}, { ...details, transcript: ' ' }, { ...details, pacing: 'warp' }, { ...details, deadline: 'Friday' },
    { ...details, niche: undefined }, { ...details, styles: 'bold' }, { ...details, length: 'x'.repeat(101) },
  ]) {
    assert.throws(() => checkJobDetails(bad));
  }
});

test('an answer keeps null for things that were not said', () => {
  const audio = { audio: new Uint8Array() };
  assert.deepEqual(readAnswer(answer(), audio, today), { details, texts });
  assert.equal(readAnswer(answer({ transcript: null }), audio, today), null); // no words heard
  assert.equal(readAnswer(answer({ deadline: addDays(today, -1) }), audio, today)?.details.deadline, null);
  assert.equal(readAnswer(answer({ transcript: 'changed' }), { text: 'typed' }, today)?.details.transcript, 'typed');
  assert.throws(() => readAnswer(answer({ texts: {} }), audio, today));
  assert.throws(() => readAnswer('secret words', audio, today), (error: Error) => !error.message.includes('secret'));
});

test('a platform that was not named is removed, so the creator is asked', () => {
  const platformFor = (transcript: string, platform: string) =>
    readAnswer(answer({ transcript, platform }), { audio: new Uint8Array() }, today)?.details.platform;
  assert.equal(platformFor('मुझे एक रील चाहिए', 'Instagram Reels'), null);
  assert.equal(platformFor('naaku oka video kaavali', 'YouTube'), null);
  for (const [transcript, platform] of [
    ['इंस्टाग्राम के लिए रील', 'Instagram Reels'], ['insta reel please', 'Instagram Reels'],
    ['ఇన్‌స్టాగ్రామ్ కోసం', 'Instagram'], ['యూట్యూబ్ కోసం', 'YouTube'], ['यूट्यूब के लिए', 'YouTube Shorts'],
    ['फ़ेसबुक के लिए', 'Facebook'], ['for Moj', 'Moj'],
  ]) {
    assert.equal(platformFor(transcript, platform), platform);
  }
});

test('a job uses the same model order as reels', async () => {
  const asked: string[] = [];
  const result = await describeJob(
    { text: 'x' },
    async (model) => {
      asked.push(model);
      if (asked.length < 3) throw new Error('timeout');
      return answer();
    },
    async () => {},
  );
  assert.deepEqual(asked, ['gemini-helium', 'gemini-helium', 'gemini-4-hydrogen']);
  assert.equal(result?.details.niche, 'food');
});

// The rest goes through real HTTP calls.
let sources: JobSource[] = [];
let reply: () => Promise<JobDescription | null>;
beforeEach(() => {
  sources = [];
  reply = async () => ({ details, texts });
});
const app = express();
app.use('/api', createApi(createMemoryStore({ editors: SAMPLE_EDITORS }), {
  describe: async (source) => {
    sources.push(source);
    return reply();
  },
  match: async () => [],
}));
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
after(() => server.close());

const creator = { 'X-Role': 'creator', 'X-User-Id': 'a'.repeat(32) };
const otherCreator = { 'X-Role': 'creator', 'X-User-Id': 'b'.repeat(32) };
const editor = { 'X-Role': 'editor', 'X-User-Id': 'sample-food' };

async function call(path: string, who: Record<string, string>, body?: BodyInit, type = 'application/json') {
  const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api${path}`, {
    method: body === undefined ? 'GET' : 'POST', headers: { ...who, 'Content-Type': type }, body,
  });
  return { status: response.status, body: await response.json() };
}
const sendAudio = (body: BodyInit, who: Record<string, string> = creator, type = 'audio/wav') =>
  call('/jobs/describe', who, body, type);

test('only creators can describe and save jobs', async () => {
  assert.equal((await sendAudio(encodeWav(tone(1)), editor)).status, 403);
  assert.equal((await sendAudio(encodeWav(tone(1)), {})).status, 401);
  assert.equal((await call('/my/jobs', editor, JSON.stringify(details))).status, 403);
  assert.equal(sources.length, 0);
});

test('good audio and text reach the model', async () => {
  assert.deepEqual((await sendAudio(encodeWav(tone(MAX_SECONDS)))).body, { details, texts });
  assert.equal((await call('/jobs/describe', creator, JSON.stringify({ text: ' hello ' }))).status, 200);
  assert.ok('audio' in sources[0]);
  assert.deepEqual(sources[1], { text: 'hello' });
});

test('bad audio and text are refused before the model is asked', async () => {
  assert.equal((await sendAudio(encodeWav(tone(1)), creator, 'audio/webm')).status, 415);
  assert.equal((await sendAudio('not audio')).status, 400);
  assert.equal((await sendAudio(encodeWav(tone(0.2)))).status, 400);
  assert.equal((await sendAudio(encodeWav(tone(61)))).status, 413);
  assert.equal((await sendAudio(encodeWav(new Float32Array(SAMPLE_RATE)))).status, 422);
  assert.equal((await call('/jobs/describe', creator, '{"text":" "}')).status, 400);
  assert.equal((await call('/jobs/describe', creator, '{broken')).status, 400);
  assert.equal((await call('/jobs/describe', creator, JSON.stringify({ text: 'x'.repeat(3001) }))).status, 400);
  assert.equal(sources.length, 0);
});

test('no words, and failing models, give clear errors', async () => {
  reply = async () => null;
  assert.equal((await sendAudio(encodeWav(tone(1)))).status, 422);
  reply = async () => { throw new Error('All Gemini models failed after 4 tries.'); };
  const failed = await sendAudio(encodeWav(tone(1)));
  assert.equal(failed.status, 503);
  assert.match(failed.body.error, /busy/);
});

test('a saved job belongs only to its creator', async () => {
  const saved = await call('/my/jobs', creator, JSON.stringify({ ...details, id: 'mine', deadline: today }));
  assert.equal(saved.status, 201);
  assert.notEqual(saved.body.id, 'mine'); // the server chooses the ID
  assert.deepEqual((await call('/my/jobs', creator)).body, [saved.body]);
  assert.deepEqual((await call('/my/jobs', otherCreator)).body, []);
  const late = JSON.stringify({ ...details, deadline: addDays(today, -1) });
  assert.equal((await call('/my/jobs', creator, late)).status, 400);
});
