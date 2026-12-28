import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { JobDetails, ReelAnalysis } from '../src/types.ts';
import { EMBEDDING_MODEL } from './config.ts';
import { connect } from './gemini.ts';

// An embedding is a list of numbers that stands for a meaning.
// Things with a similar meaning get similar numbers.
const DIMENSIONS = 768;
const EMBEDDINGS_FILE = path.join(import.meta.dirname, '../data/reel-embeddings.json');

export interface ReelEmbeddings {
  video?: number[];
  text?: number[];
  textFrom?: string; // when the analysis behind "text" was made, to notice a newer one
}
export type SavedEmbeddings = Record<string, ReelEmbeddings>; // the key is the reel ID

export function isEmbedding(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === DIMENSIONS && value.every(Number.isFinite);
}

// This model reads the task from the start of the text, so these two formats
// must stay exactly as Google documents them: one for searches, one for documents.
export function formatJob(job: JobDetails): string {
  const parts = [
    job.niche && `Topic: ${job.niche}.`,
    job.styles && `Styles: ${job.styles.join(', ')}.`,
    job.pacing && `Pace: ${job.pacing}.`,
    job.transcript,
  ];
  return `task: search result | query: ${parts.filter(Boolean).join(' ')}`;
}

export function formatAnalysis(title: string, analysis: ReelAnalysis): string {
  const { niche, styles, pacing, captionStyle, mood, summary } = analysis;
  const text = `Topic: ${niche}. Styles: ${styles.join(', ')}. Pace: ${pacing}. Captions: ${captionStyle}. Mood: ${mood}. ${summary}`;
  return `title: ${title || 'none'} | text: ${text}`;
}

// Turns one text or one MP4 video into an embedding. Tries once.
export async function embed(input: string | { video: Uint8Array }, timeoutMs: number): Promise<number[]> {
  console.log(`  Calling ${EMBEDDING_MODEL}`);
  const part =
    typeof input === 'string'
      ? { text: input }
      : { inlineData: { mimeType: 'video/mp4', data: Buffer.from(input.video).toString('base64') } };

  const response = await connect().models.embedContent({
    model: EMBEDDING_MODEL,
    contents: [{ parts: [part] }],
    config: {
      outputDimensionality: DIMENSIONS,
      httpOptions: { timeout: timeoutMs, retryOptions: { attempts: 1 } },
    },
  });
  const values = response.embeddings?.[0]?.values;
  if (!isEmbedding(values)) throw new Error('The embedding has the wrong size.');
  return values;
}

// Reads the saved embeddings. A missing file means nothing is embedded yet.
export async function loadEmbeddings(file = EMBEDDINGS_FILE): Promise<SavedEmbeddings> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
  const saved = JSON.parse(text) as SavedEmbeddings;
  for (const { video, text: words } of Object.values(saved)) {
    if ((video && !isEmbedding(video)) || (words && !isEmbedding(words))) {
      throw new Error('A saved embedding has the wrong size.');
    }
  }
  return saved;
}

export async function saveEmbeddings(results: SavedEmbeddings, file = EMBEDDINGS_FILE): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.tmp`, `${JSON.stringify(results)}\n`);
  await rename(`${file}.tmp`, file);
}
