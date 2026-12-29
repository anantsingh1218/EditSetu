import { MAX_OFFER } from '../src/brief.ts';
import { isDate } from '../src/dates.ts';
import type { JobDetails, Pacing } from '../src/types.ts';

export const MAX_TRANSCRIPT = 3000;
const PACING: unknown[] = ['slow', 'medium', 'fast'];

function textOrNull(value: unknown, field: string): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > 100) throw new Error(`Please check the ${field}.`);
  return value.trim() || null;
}

function listOrNull(value: unknown, field: string): string[] | null {
  if (value === null) return null;
  if (!Array.isArray(value) || value.length > 10) throw new Error(`Please check the ${field}.`);
  const items = value.map((item) => textOrNull(item, field)).filter((item) => item !== null);
  return items.length > 0 ? items : null;
}

// Checks job details from the browser or from Gemini. Throws when something is wrong.
// Every field must be present; null means "not said".
export function checkJobDetails(value: unknown): JobDetails {
  if (typeof value !== 'object' || value === null) throw new Error('The job details are missing.');
  const data = value as Record<string, unknown>;

  const { transcript, pacing, deadline } = data;
  if (typeof transcript !== 'string' || transcript.trim() === '' || transcript.length > MAX_TRANSCRIPT) {
    throw new Error('Please describe what you need.');
  }
  if (pacing !== null && !PACING.includes(pacing)) throw new Error('Please check the pace.');
  if (deadline !== null && !isDate(deadline)) throw new Error('Please check the deadline.');

  const isOpen = data.isOpen === true ? true : undefined;
  let budget: number | null | undefined;
  if (data.budget !== undefined && data.budget !== null) {
    if (!Number.isInteger(data.budget) || (data.budget as number) < 1 || (data.budget as number) > MAX_OFFER) {
      throw new Error('Enter your budget in whole rupees.');
    }
    budget = data.budget as number;
  } else if (data.budget === null) {
    budget = null;
  }

  // Copy only the known fields, so nothing extra gets through.
  return {
    transcript: transcript.trim(),
    language: textOrNull(data.language, 'language'),
    niche: textOrNull(data.niche, 'topic'),
    styles: listOrNull(data.styles, 'styles'),
    pacing: pacing as Pacing | null,
    length: textOrNull(data.length, 'length'),
    platform: textOrNull(data.platform, 'platform'),
    deadline,
    languages: listOrNull(data.languages, "editor's languages"),
    ...(isOpen !== undefined ? { isOpen } : {}),
    ...(budget !== undefined ? { budget } : {}),
  };
}
