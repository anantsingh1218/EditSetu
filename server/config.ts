// The only place where Gemini model names are written.
const DEFAULT_MAIN_MODEL = 'gemini-helium';
const FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];

export const EMBEDDING_MODEL = 'gemini-embedding-2';

// The models to try, in order. A Set removes duplicates and keeps the order.
// This is a function because .env is loaded after this file is imported.
export function getModels(): string[] {
  const main = process.env.GEMINI_MAIN_MODEL?.trim() || DEFAULT_MAIN_MODEL;
  return [...new Set([main, ...FALLBACK_MODELS])];
}
