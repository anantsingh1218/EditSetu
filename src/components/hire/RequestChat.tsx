import { useState, type FormEvent } from 'react';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { RequestMessage } from '../../types.ts';
import { useApi } from '../../useApi.ts';
import { Icon } from '../Icon.tsx';
import { Problem, fieldBox, mainButton, plainButton, quiet } from '../parts.tsx';

interface Props {
  briefId: string;
  identity: Identity;
  otherLabel: string; // e.g., editor's name or "Creator"
}

// Per-request chat thread shown once a brief is accepted.
export function RequestChat({ briefId, identity, otherLabel }: Props) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const messages = useApi<RequestMessage[]>(
    `/api/my/requests/${encodeURIComponent(briefId)}/messages`,
    identity,
    refreshKey,
  );

  async function send(event: FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setIsSending(true);
    setProblem(null);
    try {
      await sendApi<RequestMessage>(`/api/my/requests/${encodeURIComponent(briefId)}/messages`, identity, {
        text: trimmed,
      });
      setText('');
      setRefreshKey((n) => n + 1);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <section aria-label="Messages" className="mt-5 border-t border-indigo-night/15 pt-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-xl font-bold">Messages</h3>
        <button type="button" onClick={() => setRefreshKey((n) => n + 1)} className={`${plainButton} min-h-10 px-3 text-base`}>
          <Icon name="refresh" className="size-5" />
          Refresh
        </button>
      </div>

      <div aria-live="polite" className="mt-3 grid gap-2.5">
        {messages.status === 'loading' && <p className={quiet}>Loading messages…</p>}
        {messages.status === 'error' && <p className={quiet}>{messages.message}</p>}
        {messages.status === 'ready' && messages.data.length === 0 && (
          <p className={quiet}>No messages yet. Say hello or share your footage link.</p>
        )}
        {messages.status === 'ready' &&
          messages.data.map((msg) => {
            const isMine = msg.senderRole === identity.role;
            return (
              <div
                key={msg.id}
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${
                  isMine ? 'ml-auto bg-indigo-soft text-indigo-night' : 'border border-indigo-night/15 bg-cream'
                }`}
              >
                <p className={`text-sm font-semibold ${quiet}`}>{isMine ? 'You' : otherLabel}</p>
                <p className="mt-0.5 break-words whitespace-pre-line">{msg.text}</p>
              </div>
            );
          })}
      </div>

      {problem && (
        <Problem>
          <p>{problem}</p>
        </Problem>
      )}

      <form onSubmit={(event) => void send(event)} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor={`chat-${briefId}`} className="sr-only">
          Write a message
        </label>
        <input
          id={`chat-${briefId}`}
          name="message"
          autoComplete="off"
          maxLength={1000}
          placeholder="Write a message or paste a Drive link…"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className={`${fieldBox} mt-0 min-w-0 flex-1`}
        />
        <button type="submit" disabled={isSending || text.trim() === ''} className={`${mainButton} shrink-0`}>
          <Icon name="send" />
          {isSending ? 'Sending…' : 'Send'}
        </button>
      </form>
    </section>
  );
}
