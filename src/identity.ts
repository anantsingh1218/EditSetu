import type { Role } from './types.ts';

export interface Identity {
  role: Role;
  id: string;
}

// localStorage can be blocked in some browsers, so failures are ignored.
export function readSaved(key: string): string | null {
  try {
    return localStorage.getItem(`editsetu.${key}`);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(`editsetu.${key}`, value);
  } catch {
    // The choice then lasts only until the page is closed.
  }
}

// Returns this browser's private creator ID, making one on the first visit.
export function getCreatorId(): string {
  const saved = readSaved('creatorId');
  if (saved && /^[0-9a-f]{32}$/.test(saved)) return saved;

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  save('creatorId', id);
  return id;
}
