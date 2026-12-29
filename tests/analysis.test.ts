// Checks validation, saving and the retry order. Nothing here calls Gemini.
import './no-network.ts';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { checkAnalysis, loadAnalyses, saveAnalyses } from '../server/analysis.ts';
import { getModels } from '../server/config.ts';
import { analyzeReel, askOnce, classifyError, type GeminiClient } from '../server/gemini.ts';
import { SAMPLE_EDITORS, SAMPLE_REELS } from '../server/samples.ts';

const main = 'gemini-helium';
const hydrogen = 'gemini-4-hydrogen';
const lite = 'gemini-3.5-flash-lite';
delete process.env.GEMINI_MAIN_MODEL; // start every test from the default

// Errors written the way Gemini sends them.
const limitError = (text: string) => Object.assign(new Error(text), { status: 429 });
const daily = limitError('429 Rate limit exceeded (limit: 20 requests per day on Free Tier). Please retry in 12h40m12s.');
const perMinute = limitError('429 Rate limit exceeded (limit: 5 requests per minute). Please retry in 37s.');
const good = {
  niche: 'test', styles: ['quick cuts'], pacing: 'unclear', captionStyle: 'none', mood: 'test', summary: 'test',
} as const;
const video = 'public/reels/tech.mp4';

// A stand-in model that gives the listed answers in order. An Error is thrown.
function fakeModel(answers: (string | Error)[]) {
  const asked: string[] = [];
  const ask = async (model: string) => {
    asked.push(model);
    const answer = answers[asked.length - 1];
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const calls = { uploads: 0, removals: 0 };
  const client: GeminiClient = {
    ask,
    async upload() { calls.uploads += 1; return { name: 'files/test', uri: 'test' }; },
    async remove() { calls.removals += 1; },
  };
  return { asked, client, calls };
}

test('a correct analysis passes and extra fields are dropped', () => {
  assert.deepEqual(checkAnalysis({ ...good, extra: 'x' }), good);
});

test('a wrong analysis is refused', () => {
  for (const bad of [
    null, 'text', {}, { ...good, pacing: 'super fast' }, { ...good, mood: ' ' }, { ...good, niche: 5 },
    { ...good, styles: [] }, { ...good, styles: 'fast' }, { ...good, styles: ['bold captions', 'cuts'] }, { ...good, styles: [1] }, { ...good, summary: 'x'.repeat(601) },
  ]) {
    assert.throws(() => checkAnalysis(bad));
  }
});

test('the main model comes from the environment, and duplicates are skipped', () => {
  assert.deepEqual(getModels(), [main, hydrogen, lite]);
  try {
    process.env.GEMINI_MAIN_MODEL = lite;
    assert.deepEqual(getModels(), [lite, hydrogen]);
    process.env.GEMINI_MAIN_MODEL = '';
    assert.deepEqual(getModels(), [main, hydrogen, lite]);
  } finally {
    delete process.env.GEMINI_MAIN_MODEL;
  }
});

test('daily and per-minute limits are told apart', () => {
  assert.equal(classifyError(daily).kind, 'daily');
  assert.equal(classifyError(limitError('429 Please retry in 3h2m1s')).kind, 'daily');
  assert.deepEqual(classifyError(perMinute), { kind: 'minute', waitMs: 38_000 });
  assert.deepEqual(classifyError(limitError('429 Too many requests')), { kind: 'minute', waitMs: 61_000 });
  assert.equal(classifyError(new Error('timeout')).kind, 'other');
});

test('models are tried in the right order', async () => {
  const ok = JSON.stringify(good);
  const cases: { answers: (string | Error)[]; asked: string[]; waits: number[] }[] = [
    { answers: [ok], asked: [main], waits: [] },
    { answers: ['not json', ok], asked: [main, main], waits: [2_000] },
    { answers: [new Error('timeout'), '{}', ok], asked: [main, main, hydrogen], waits: [2_000] },
    // A daily limit is never retried.
    { answers: [daily, ok], asked: [main, hydrogen], waits: [] },
    { answers: [daily, daily, ok], asked: [main, hydrogen, lite], waits: [] },
    // A per-minute limit waits as asked, and is retried once on any model.
    { answers: [perMinute, ok], asked: [main, main], waits: [38_000] },
    { answers: [daily, perMinute, perMinute, ok], asked: [main, hydrogen, hydrogen, lite], waits: [38_000] },
  ];
  for (const { answers, asked, waits } of cases) {
    const fake = fakeModel(answers);
    const waited: number[] = [];
    const result = await analyzeReel(video, fake.client, async (ms) => waited.push(ms));
    assert.deepEqual(fake.asked, asked);
    assert.deepEqual(waited, waits);
    assert.equal(result.model, asked.at(-1)); // the saved name is the model that answered
    assert.deepEqual(fake.calls, { uploads: 1, removals: 1 }); // sent once, then cleaned up
  }
});

test('when all models fail there is a clear error, and the key is never shown', async (t) => {
  const lines: string[] = [];
  t.mock.method(console, 'log', (line: string) => lines.push(line));
  t.mock.method(console, 'warn', (line: string) => lines.push(line));
  process.env.GEMINI_API_KEY = 'fake-test-key';
  try {
    const broken = fakeModel(Array(4).fill(new Error('bad fake-test-key')));
    await assert.rejects(analyzeReel(video, broken.client, async () => {}), /All Gemini models failed after 4 tries/);
    assert.deepEqual(broken.asked, [main, main, hydrogen, lite]);
    for (const model of [main, hydrogen, lite]) {
      assert.ok(lines.some((line) => line.includes(`Calling ${model}`)));
    }
    assert.ok(!lines.join().includes('fake-test-key'));
  } finally {
    delete process.env.GEMINI_API_KEY;
  }
});

test('tests cannot reach the real Gemini API', async () => {
  await assert.rejects(fetch('https://generativelanguage.googleapis.com/'), /Tests must not use the network/);
  await assert.rejects(analyzeReel(video), /GEMINI_API_KEY is not set/);
});

test('results are saved and loaded, and a broken file is refused', async () => {
  const file = path.join(await mkdtemp(path.join(tmpdir(), 'editsetu-')), 'results.json');
  assert.deepEqual(await loadAnalyses(file), {});
  const results = { r1: { model: main, analysedAt: '2026-12-28T00:00:00.000Z', analysis: { ...good, styles: ['quick cuts'] } } };
  await saveAnalyses(results, file);
  assert.deepEqual(await loadAnalyses(file), results);
  await writeFile(file, '{"r1":{"analysis":{}}}');
  await assert.rejects(loadAnalyses(file));
});

test('each sample editor is marked as a sample and has one reel with a real video', () => {
  assert.equal(SAMPLE_EDITORS.length, 4);
  for (const editor of SAMPLE_EDITORS) {
    assert.equal(editor.isSample, true);
    const reels = SAMPLE_REELS.filter((reel) => reel.editorId === editor.id);
    assert.equal(reels.length, 1);
    assert.ok(existsSync(path.join('public', reels[0].videoUrl)));
  }
});

test('askOnce falls back across models once each and stops on success', async () => {
  const asked: string[] = [];
  const answer = await askOnce('sys', {}, 'in', async (model, _sys, _schema, _input, timeoutMs) => {
    asked.push(model);
    assert.ok(timeoutMs > 0 && timeoutMs <= 20_000);
    if (model !== lite) throw daily;
    return '{"ok":true}';
  });
  assert.equal(answer, '{"ok":true}');
  assert.deepEqual(asked, [main, hydrogen, lite]);
});

test('askOnce throws a clear error when every model fails', async () => {
  const asked: string[] = [];
  await assert.rejects(
    askOnce('sys', {}, 'in', async (model) => {
      asked.push(model);
      throw new Error('busy');
    }),
    /All Gemini models failed after 3 tries/,
  );
  assert.deepEqual(asked, [main, hydrogen, lite]);
});
