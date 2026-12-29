import type { FeedReel, JobDetails } from '../src/types.ts';
import type { SavedEmbeddings } from './embeddings.ts';

// Words that say nothing about the topic or the style.
const IGNORED = new Set(['a', 'an', 'and', 'the', 'of', 'for', 'in', 'on', 'with', 'video', 'reel', 'channel', 'content']);
// Different words that creators use for the same thing.
const SAME_WORD: Record<string, string> = {
  fast: 'quick', rapid: 'quick', snappy: 'quick', smooth: 'soft', gentle: 'soft',
  big: 'bold', large: 'bold', crossfade: 'fade', dissolve: 'fade', subtitle: 'caption', text: 'caption',
};

function getWords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .map((word) => (word.length > 3 ? word.replace(/s$/, '') : word))
    .filter((word) => word !== '' && !IGNORED.has(word));
  return new Set(words.map((word) => SAME_WORD[word] ?? word));
}

const contains = (all: Set<string>, some: Set<string>) => some.size > 0 && [...some].every((word) => all.has(word));

export interface Shared {
  topic: boolean;
  pace: boolean;
  styles: string[]; // the reel's own names for the shared styles
}

// What a job and a reel have in common, found without Gemini.
export function findShared(job: JobDetails, reel: FeedReel): Shared {
  const { analysis } = reel;
  if (!analysis) return { topic: false, pace: false, styles: [] };

  const topicWords = getWords(`${analysis.niche} ${analysis.summary}`);
  const jobStyles = (job.styles ?? []).map(getWords);
  return {
    topic: [...getWords(job.niche ?? '')].some((word) => topicWords.has(word)),
    pace: job.pacing !== null && job.pacing === analysis.pacing,
    styles: analysis.styles.filter((style) => {
      const words = getWords(style);
      return jobStyles.some((wanted) => contains(words, wanted) || contains(wanted, words));
    }),
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let sizeA = 0;
  let sizeB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    sizeA += a[i] ** 2;
    sizeB += b[i] ** 2;
  }
  return sizeA === 0 || sizeB === 0 ? 0 : dot / Math.sqrt(sizeA * sizeB);
}

// Stretches scores so the lowest is 0 and the highest is 1.
// A missing score counts as the lowest. Equal scores all become 0.
export function normalise(scores: (number | null)[]): number[] {
  const known = scores.filter((score) => score !== null);
  if (known.length === 0) return scores.map(() => 0);
  const low = Math.min(...known);
  const range = Math.max(...known) - low;
  return scores.map((score) => (score === null || range === 0 ? 0 : (score - low) / range));
}

// Compares the job with the video and with the analysis text, half each.
function scoreByMeaning(reels: FeedReel[], embeddings: SavedEmbeddings, jobEmbedding: number[]): number[] {
  const compare = (kind: 'video' | 'text') =>
    normalise(
      reels.map((reel) => {
        const embedding = embeddings[reel.id]?.[kind];
        return embedding ? cosineSimilarity(jobEmbedding, embedding) : null;
      }),
    );
  const video = compare('video');
  const text = compare('text');
  return reels.map((_, index) => 0.5 * video[index] + 0.5 * text[index]);
}

// The simple way, used when embeddings do not work. Topic counts most.
function scoreByWords(reels: FeedReel[], job: JobDetails): number[] {
  return reels.map((reel) => {
    const shared = findShared(job, reel);
    return (shared.topic ? 2 : 0) + (shared.pace ? 1 : 0) + Math.min(shared.styles.length, 3) / 3;
  });
}

// Puts the best reels first. Without a job embedding it uses the simple way.
export function rankReels(
  job: JobDetails,
  reels: FeedReel[],
  embeddings: SavedEmbeddings,
  jobEmbedding: number[] | null,
): FeedReel[] {
  const scores = jobEmbedding ? scoreByMeaning(reels, embeddings, jobEmbedding) : scoreByWords(reels, job);
  const wanted = new Set(job.languages?.map((language) => language.toLowerCase()));

  // Unavailable editors go last. Then a requested language counts, then the score.
  const group = ({ editor }: FeedReel) => {
    if (!editor.available) return 2;
    return editor.languages.some((language) => wanted.has(language.toLowerCase())) ? 0 : 1;
  };
  return reels
    .map((reel, index) => ({ reel, group: group(reel), score: scores[index] }))
    .sort((a, b) => a.group - b.group || b.score - a.score)
    .map(({ reel }) => reel);
}
