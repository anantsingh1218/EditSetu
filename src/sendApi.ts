import type { Identity } from './identity.ts';

// Sends data to our server. Throws an error with a message that can be shown.
export async function sendApi<T>(
  path: string,
  identity: Identity | undefined,
  body: Blob | object,
  signal?: AbortSignal,
): Promise<T> {
  const isFile = body instanceof Blob;
  let response: Response;
  try {
    const headers: Record<string, string> = {
      'Content-Type': isFile ? body.type : 'application/json',
      ...(identity?.id ? { 'X-Role': identity.role, 'X-User-Id': identity.id } : {}),
    };
    response = await fetch(path, {
      method: 'POST',
      headers,
      credentials: 'same-origin',
      body: isFile ? body : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('We could not reach the server. Check your connection.');
  }
  // A proxy can answer with a web page instead of JSON.
  const answer = await response.json().catch(() => null);
  if (!response.ok || answer === null) throw new Error(answer?.error ?? 'Something went wrong. Please try again.');
  return answer as T;
}
