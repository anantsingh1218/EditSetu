export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'editsetu-theme';

export function readSavedTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // Ignore storage errors in restricted contexts.
  }
  return 'light';
}

function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(mode: ThemeMode): void {
  const resolved = resolveTheme(mode);
  document.documentElement.dataset.theme = resolved;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

// Applies the saved theme on app startup and tracks OS changes when set to "system".
export function initTheme(): void {
  const mode = readSavedTheme();
  document.documentElement.dataset.theme = resolveTheme(mode);
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (readSavedTheme() === 'system') {
      document.documentElement.dataset.theme = resolveTheme('system');
    }
  });
}
