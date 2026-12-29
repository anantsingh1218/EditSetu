import { useEffect, useState } from 'react';
import type { Identity } from './identity.ts';

export type ApiState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T };

// Loads data from our server and sends who is asking in the headers.
// A null path means "not yet", and stays in the loading state.
// A new refreshKey loads the same path again.
export function useApi<T>(path: string | null, identity?: Identity, refreshKey = 0): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({ status: 'loading' });
  const role = identity?.role;
  const id = identity?.id;

  useEffect(() => {
    setState({ status: 'loading' });
    if (path === null) return;
    const url = path;
    const controller = new AbortController();

    async function load() {
      try {
        const headers: Record<string, string> = role && id ? { 'X-Role': role, 'X-User-Id': id } : {};
        const response = await fetch(url, { headers, credentials: 'same-origin', signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        if (!controller.signal.aborted) setState({ status: 'ready', data: body as T });
      } catch {
        if (controller.signal.aborted) return; // the user moved to another screen
        setState({ status: 'error', message: 'Could not load this. Refresh the page to try again.' });
      }
    }
    void load();

    return () => controller.abort();
  }, [path, role, id, refreshKey]);

  return state;
}
