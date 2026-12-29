import type { FeedReel, Reel } from './types.ts';

export interface EditFilters {
  style?: string;
  language?: string;
  software?: string;
  maxBudget?: number;
  availableOnly?: boolean;
  query?: string;
}

// The labels of one edit, taken from its saved analysis.
export function getStyles({ analysis }: Pick<Reel, 'analysis'>): string[] {
  if (!analysis) return [];
  const pace = analysis.pacing === 'unclear' ? [] : [`${analysis.pacing} pace`];
  return [analysis.niche, ...pace, ...analysis.styles].map((style) => style.trim().toLowerCase()).filter(Boolean);
}

// Every label once. Labels shared by more edits come first.
export function listStyles(reels: Pick<Reel, 'analysis'>[]): string[] {
  const counts = new Map<string, number>();
  for (const reel of reels) {
    for (const style of new Set(getStyles(reel))) counts.set(style, (counts.get(style) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([style]) => style);
}

function listEditorField(reels: FeedReel[], pick: (reel: FeedReel) => string[]): string[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const reel of reels) {
    const seen = new Set<string>();
    for (const raw of pick(reel)) {
      const label = raw.trim();
      const key = label.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const prev = counts.get(key);
      counts.set(key, { label: prev?.label ?? label, count: (prev?.count ?? 0) + 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).map((item) => item.label);
}

export const listLanguages = (reels: FeedReel[]): string[] => listEditorField(reels, (reel) => reel.editor.languages);
export const listSoftware = (reels: FeedReel[]): string[] => listEditorField(reels, (reel) => reel.editor.software);

// Filters edits by style, language, software, budget, availability, and free-text query.
export function filterEdits(reels: FeedReel[], filters: EditFilters): FeedReel[] {
  const style = filters.style?.trim().toLowerCase();
  const language = filters.language?.trim().toLowerCase();
  const software = filters.software?.trim().toLowerCase();
  const query = filters.query?.trim().toLowerCase();

  return reels.filter((reel) => {
    if (style && !getStyles(reel).includes(style)) return false;
    if (language && !reel.editor.languages.some((item) => item.toLowerCase() === language)) return false;
    if (software && !reel.editor.software.some((item) => item.toLowerCase() === software)) return false;
    if (filters.maxBudget !== undefined && reel.editor.startingRate > filters.maxBudget) return false;
    if (filters.availableOnly && !reel.editor.available) return false;
    if (query) {
      const haystack = [
        reel.title,
        reel.editor.name,
        reel.editor.city,
        ...reel.editor.languages,
        ...reel.editor.software,
        ...getStyles(reel),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

// One edit for each editor, in the order of the feed.
export function pickOnePerEditor(reels: FeedReel[]): FeedReel[] {
  return reels.filter((reel, index) => reels.findIndex((other) => other.editorId === reel.editorId) === index);
}

// Local sample edits keep a matching JPEG poster beside each MP4.
export function getPosterUrl(videoUrl: string): string | undefined {
  return videoUrl.startsWith('/reels/') && /\.mp4$/i.test(videoUrl)
    ? videoUrl.replace(/\.mp4$/i, '.jpg')
    : undefined;
}
