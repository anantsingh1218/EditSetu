import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ReelAnalysis } from '../src/types.ts';

const RESULTS_FILE = path.join(import.meta.dirname, '../data/reel-analysis.json');

// One saved result. The model name shows which model really answered.
export interface SavedAnalysis {
  model: string;
  analysedAt: string;
  analysis: ReelAnalysis;
}
export type SavedAnalyses = Record<string, SavedAnalysis>; // the key is the reel ID

const TEXT_FIELDS = ['niche', 'captionStyle', 'mood', 'summary'] as const;
const PACING: unknown[] = ['slow', 'medium', 'fast', 'unclear'];

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value.length <= 600;
}

// Checks data we did not write ourselves. Throws when anything is wrong,
// so a broken answer is never saved or shown.
export function checkAnalysis(value: unknown): ReelAnalysis {
  if (typeof value !== 'object' || value === null) throw new Error('The analysis is not an object.');
  const data = value as Record<string, unknown>;

  for (const field of TEXT_FIELDS) {
    if (!isText(data[field])) throw new Error(`The analysis has a bad "${field}".`);
  }
  if (!PACING.includes(data.pacing)) throw new Error('The analysis has a bad "pacing".');
  const { styles } = data;
  if (!Array.isArray(styles) || styles.length < 1 || styles.length > 5 || !styles.every(isText)) {
    throw new Error('The analysis has bad "styles".');
  }

  // One word such as "cuts" or "framing" is too vague to compare editors.
  const isVague = (style: string) => style !== 'unclear' && !style.trim().includes(' ');
  if (styles.some(isVague)) throw new Error('The analysis has a vague style.');

  // Copy only the known fields, so nothing extra gets through.
  const { niche, pacing, captionStyle, mood, summary } = data as unknown as ReelAnalysis;
  return { niche, styles, pacing, captionStyle, mood, summary };
}

// Reads all saved results. A missing file means nothing is analysed yet.
export async function loadAnalyses(file = RESULTS_FILE): Promise<SavedAnalyses> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
  const saved = JSON.parse(text) as SavedAnalyses;
  for (const entry of Object.values(saved)) checkAnalysis(entry?.analysis);
  return saved;
}

// Writes to a temporary file first, so a crash cannot leave half a file.
export async function saveAnalyses(results: SavedAnalyses, file = RESULTS_FILE): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.tmp`, `${JSON.stringify(results, null, 2)}\n`);
  await rename(`${file}.tmp`, file);
}
