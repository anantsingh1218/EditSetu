import { useEffect, useState } from 'react';
import type { Identity } from './identity.ts';

export type ApiState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T };

// Loads data from our server and sends who is asking in the headers.
export function useApi<T>(path: string, identity?: Identity): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({ status: 'loading' });
  const role = identity?.role;
  const id = identity?.id;

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });

    async function load() {
      try {
        const headers: Record<string, string> = role && id ? { 'X-Role': role, 'X-User-Id': id } : {};
        const response = await fetch(path, { headers, signal: controller.signal });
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
  }, [path, role, id]);

  return state;
}
