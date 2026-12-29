import { useMemo, useState } from 'react';
import type { Identity } from '../identity.ts';
import type { ChatThreadSummary } from '../types.ts';
import { useApi } from '../useApi.ts';
import { ChatThread } from './ChatThread.tsx';
import { getInitials } from './EditorDetails.tsx';
import { Message } from './Message.tsx';
import { Problem, card, pageTitle, plainButton, quiet } from './parts.tsx';
import { SearchInput } from './ui/SearchInput.tsx';

interface Props {
  identity: Identity;
  initialThreadId?: string;
  initialThread?: ChatThreadSummary;
  startError?: string | null;
  onRetryStart?: () => void;
  onSelectThread?: (threadId: string | undefined) => void;
  onThreadOpened?: (thread: ChatThreadSummary) => void;
  onOpenRequest?: (briefId: string) => void;
}

// Unified Messages inbox for both Creators and Editors.
export function ChatInbox({
  identity,
  initialThreadId,
  initialThread,
  startError,
  onRetryStart,
  onSelectThread,
  onThreadOpened,
  onOpenRequest,
}: Props) {
  const [localThreadId, setLocalThreadId] = useState<string | undefined>(initialThreadId);
  const [selectedThread, setSelectedThread] = useState<ChatThreadSummary | undefined>(initialThread);
  const activeThreadId = onSelectThread ? initialThreadId : localThreadId;
  const setActiveThreadId = onSelectThread ?? setLocalThreadId;

  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState('');
  // Skip fetching the inbox list while a specific thread is open.
  const threads = useApi<ChatThreadSummary[]>(activeThreadId ? null : '/api/my/chats', identity, refreshKey);

  const filteredThreads = useMemo(() => {
    if (threads.status !== 'ready') return [];
    const q = search.trim().toLowerCase();
    if (!q) return threads.data;
    return threads.data.filter((thread) =>
      [thread.peerName, thread.editorCity, thread.lastMessage].join(' ').toLowerCase().includes(q),
    );
  }, [threads, search]);

  if (activeThreadId) {
    const knownThread =
      (initialThread?.id === activeThreadId ? initialThread : undefined) ??
      (selectedThread?.id === activeThreadId ? selectedThread : undefined);
    return (
      <ChatThread
        key={activeThreadId}
        threadId={activeThreadId}
        initialThread={knownThread}
        identity={identity}
        onBack={() => {
          setActiveThreadId(undefined);
          setRefreshKey((n) => n + 1);
        }}
        onOpenRequest={onOpenRequest}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pt-5 pb-12 sm:px-8 lg:pt-10">
      <h1 className={`mb-4 ${pageTitle}`}>Messages</h1>

      <div className="mb-5">
        <SearchInput
          id="messages-search"
          name="messagesSearch"
          label="Search messages"
          placeholder="Search conversations by name or message…"
          value={search}
          onChange={setSearch}
        />
      </div>

      {startError && (
        <div className="mb-4">
          <Problem>
            <p>{startError}</p>
            {onRetryStart && (
              <button type="button" onClick={onRetryStart} className={`${plainButton} mt-2 min-h-10 px-4 text-sm`}>
                Try again
              </button>
            )}
          </Problem>
        </div>
      )}

      {threads.status === 'loading' && <Message title="Loading messages…" />}
      {threads.status === 'error' && (
        <div>
          <Message title="Messages did not load" text={threads.message} />
          <div className="mt-4">
            <button type="button" onClick={() => setRefreshKey((n) => n + 1)} className={plainButton}>
              Try again
            </button>
          </div>
        </div>
      )}
      {threads.status === 'ready' && threads.data.length === 0 && (
        <Message
          title="No conversations yet"
          text={
            identity.role === 'creator'
              ? 'Open any edit on Explore and tap Message to start chatting with an editor.'
              : 'When a creator messages you about an edit, your conversation will appear here.'
          }
        />
      )}

      {threads.status === 'ready' && threads.data.length > 0 && filteredThreads.length === 0 && (
        <Message title="No matching conversations" text="Try searching with another name or keyword." />
      )}

      {threads.status === 'ready' && filteredThreads.length > 0 && (
        <ul className="grid gap-3">
          {filteredThreads.map((thread) => (
            <li key={thread.id}>
              <button
                type="button"
                onClick={() => {
                  setSelectedThread(thread);
                  onThreadOpened?.(thread);
                  setActiveThreadId(thread.id);
                }}
                className={`${card} flex w-full items-center gap-4 text-left transition-colors hover:border-indigo-night/40 hover:bg-indigo-soft/25`}
              >
                <span
                  aria-hidden="true"
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-marigold font-display text-lg font-bold text-indigo-night"
                >
                  {getInitials(thread.peerName)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate font-display text-xl font-bold">{thread.peerName}</p>
                    <span className={`shrink-0 text-xs ${quiet}`}>
                      {thread.messageCount} {thread.messageCount === 1 ? 'msg' : 'msgs'}
                    </span>
                  </div>
                  <p className={`mt-0.5 truncate text-base ${quiet}`}>{thread.lastMessage}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
