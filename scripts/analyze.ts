// Run with "npm run analyze". For each reel it saves an analysis and two embeddings,
// one of the video and one of the analysis text. Finished work is skipped.
// To analyse a reel again, delete its entry from data/reel-analysis.json first.
// Its text embedding is then made again too.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { loadAnalyses, saveAnalyses } from '../server/analysis.ts';
import { embed, formatAnalysis, loadEmbeddings, saveEmbeddings } from '../server/embeddings.ts';
import { analyzeReel, describeError } from '../server/gemini.ts';
import { SAMPLE_REELS } from '../server/samples.ts';

if (existsSync('.env')) process.loadEnvFile('.env');
if (!process.env.GEMINI_API_KEY) {
  console.error('GEMINI_API_KEY is not set. Add it to your .env file.');
  process.exit(1);
}

const TIMEOUT_MS = 60_000;
const saved = await loadAnalyses();
const embeddings = await loadEmbeddings();
let failed = 0;

// One at a time, and saved after each one, so finished work is never lost.
for (const reel of SAMPLE_REELS) {
  if (saved[reel.id]) {
    console.log(`${reel.id}: already saved, skipped`);
    continue;
  }
  console.log(`${reel.id}: analysing…`);
  try {
    const result = await analyzeReel(path.join('public', reel.videoUrl));
    saved[reel.id] = { model: result.model, analysedAt: new Date().toISOString(), analysis: result.analysis };
    await saveAnalyses(saved);
    console.log(`${reel.id}: saved, using ${result.model}`);
  } catch (error) {
    failed += 1;
    console.error(`${reel.id}: not analysed. ${(error as Error).message}`);
  }
}

for (const reel of SAMPLE_REELS) {
  const entry = (embeddings[reel.id] ??= {});
  const result = saved[reel.id];
  try {
    if (!entry.video) {
      console.log(`${reel.id}: embedding the video…`);
      entry.video = await embed({ video: await readFile(path.join('public', reel.videoUrl)) }, TIMEOUT_MS);
      await saveEmbeddings(embeddings);
    }
    if (result && entry.textFrom !== result.analysedAt) {
      console.log(`${reel.id}: embedding the analysis…`);
      entry.text = await embed(formatAnalysis(reel.title, result.analysis), TIMEOUT_MS);
      entry.textFrom = result.analysedAt;
      await saveEmbeddings(embeddings);
    }
    console.log(`${reel.id}: embeddings are ready`);
  } catch (error) {
    failed += 1;
    console.error(`${reel.id}: embedding failed. ${describeError(error)}`);
  }
}

if (failed > 0) {
  console.error(`${failed} step(s) failed. Run "npm run analyze" again to retry them.`);
  process.exitCode = 1;
}
