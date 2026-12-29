// Standard ISO-639 language codes covering all 22 Indian scheduled languages plus major global languages.
// Resolved dynamically through the browser/Node built-in Intl.DisplayNames API (no heavy package needed).
const INDIAN_LANGUAGE_CODES = [
  'hi', 'en', 'te', 'ta', 'kn', 'ml', 'mr', 'gu', 'bn', 'pa',
  'or', 'as', 'ur', 'ks', 'ne', 'sd', 'sa', 'mai', 'doi', 'kok', 'mni', 'sat',
] as const;

const GLOBAL_LANGUAGE_CODES = [
  'ar', 'bg', 'cs', 'da', 'de', 'el', 'es', 'fa', 'fi', 'fil',
  'fr', 'he', 'hr', 'hu', 'id', 'it', 'ja', 'ko', 'ms', 'nl',
  'no', 'pl', 'pt', 'ro', 'ru', 'sk', 'sr', 'sv', 'sw', 'th',
  'tr', 'uk', 'vi', 'zh',
] as const;

function buildLanguageNames(): string[] {
  const display =
    typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
      ? new Intl.DisplayNames(['en'], { type: 'language' })
      : null;

  const seen = new Set<string>();
  const names: string[] = [];

  for (const code of [...INDIAN_LANGUAGE_CODES, ...GLOBAL_LANGUAGE_CODES]) {
    const resolved = display?.of(code)?.trim();
    if (!resolved || resolved.toLowerCase() === code) continue;
    const key = resolved.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(resolved);
    }
  }

  return names.sort((a, b) => a.localeCompare(b));
}

export const ALL_LANGUAGES: string[] = buildLanguageNames();

// Merges any custom languages from live data with the full standard language list.
export function listAllLanguages(extra: string[] = []): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const item of [...ALL_LANGUAGES, ...extra]) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(trimmed);
    }
  }
  return merged.sort((a, b) => a.localeCompare(b));
}
