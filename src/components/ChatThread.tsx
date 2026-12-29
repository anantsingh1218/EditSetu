import {
  Check,
  Download,
  FileText,
  Globe,
  Mic,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { MAX_REVISIONS, MAX_SECTION, SECTIONS } from '../brief.ts';
import type { Identity } from '../identity.ts';
import { ALL_LANGUAGES } from '../languages.ts';
import { sendApi } from '../sendApi.ts';
import { toSpeech, type Speech } from '../speech.ts';
import type {
  Brief,
  BriefContent,
  BriefDraft,
  BriefTranslation,
  ChatThreadSummary,
  DirectMessage,
  JobDetails,
  PaymentMethod,
} from '../types.ts';
import { useApi } from '../useApi.ts';
import { useRecorder } from '../useRecorder.ts';
import { getInitials, rupees } from './EditorDetails.tsx';
import { StatusLabel } from './hire/BriefSections.tsx';
import { Message } from './Message.tsx';
import { BackButton, Problem, card, fieldBox, mainButton, plainButton, quiet } from './parts.tsx';

interface Props {
  threadId: string;
  initialThread?: ChatThreadSummary;
  identity: Identity;
  onBack: () => void;
  onOpenRequest?: (briefId: string) => void;
}

const LANG_STORAGE_KEY = 'editsetu-chat-translate-lang';

function readPreferredLang(): string {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved) return saved;
  } catch {
    // Ignore storage errors.
  }
  return 'Hindi';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function withChatMediaParams(url: string, identity: Identity, downloadName?: string): string {
  if (!url.startsWith('/api/')) return url;
  const params = new URLSearchParams();
  if (downloadName) {
    params.set('download', '1');
    params.set('name', downloadName);
  }
  if (identity.id) {
    params.set('demoRole', identity.role);
    params.set('demoUid', identity.id);
  }
  const query = params.toString();
  if (!query) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${query}`;
}

// Direct Creator ↔ Editor conversation with + menu (Attach file + AI Pitch Builder) and receiver-side translation.
export function ChatThread({ threadId, initialThread, identity, onBack, onOpenRequest }: Props) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadedThread, setLoadedThread] = useState<ChatThreadSummary | null>(initialThread ?? null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [hasLoadedMessages, setHasLoadedMessages] = useState(false);
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showPitchModal, setShowPitchModal] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [targetLang, setTargetLang] = useState<string>(() => readPreferredLang());

  // Per-message on-demand translations keyed by `${msgId}:${lang}`
  const [textTranslations, setTextTranslations] = useState<Record<string, string>>({});
  const [briefTranslations, setBriefTranslations] = useState<Record<string, BriefTranslation>>({});
  const [showingTranslated, setShowingTranslated] = useState<Record<string, boolean>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [answeringBriefId, setAnsweringBriefId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const chat = useApi<{ thread: ChatThreadSummary; messages: DirectMessage[] }>(
    `/api/my/chats/${encodeURIComponent(threadId)}/messages`,
    identity,
    refreshKey,
  );

  // Sync loaded thread and messages without unmounting the composer on subsequent sends.
  useEffect(() => {
    if (chat.status === 'ready') {
      setLoadedThread(chat.data.thread);
      setMessages(chat.data.messages);
      setHasLoadedMessages(true);
    }
  }, [chat]);

  // Live polling every 3s while the tab is visible so incoming messages appear automatically.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setRefreshKey((n) => n + 1);
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [threadId]);

  // Close the + menu when clicking outside.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  // Auto-scroll to latest message when list updates.
  const messageCount = messages.length;
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messageCount]);

  function changeTargetLang(next: string) {
    setTargetLang(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors.
    }
  }

  async function sendText(event: FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || isSending) return;
    setIsSending(true);
    setProblem(null);
    try {
      const saved = await sendApi<DirectMessage>(`/api/my/chats/${encodeURIComponent(threadId)}/messages`, identity, {
        text: trimmed,
      });
      setMessages((prev) => [...prev, saved]);
      setHasLoadedMessages(true);
      setText('');
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsSending(false);
    }
  }

  async function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setProblem('File must be 25 MB or smaller.');
      return;
    }
    setMenuOpen(false);
    setIsUploading(true);
    setProblem(null);
    try {
      const blob = new Blob([file], { type: file.type || 'application/octet-stream' });
      const saved = await sendApi<DirectMessage>(
        `/api/my/chats/${encodeURIComponent(threadId)}/attachments?name=${encodeURIComponent(file.name)}`,
        identity,
        blob,
      );
      setMessages((prev) => [...prev, saved]);
      setHasLoadedMessages(true);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsUploading(false);
    }
  }

  async function toggleTranslateMessage(msg: DirectMessage) {
    const key = `${msg.id}:${targetLang}`;
    if (showingTranslated[msg.id] && (textTranslations[key] || briefTranslations[key])) {
      setShowingTranslated((prev) => ({ ...prev, [msg.id]: false }));
      return;
    }
    if (msg.kind === 'pitch' && msg.brief) {
      if (briefTranslations[key]) {
        setShowingTranslated((prev) => ({ ...prev, [msg.id]: true }));
        return;
      }
      setTranslatingId(msg.id);
      setProblem(null);
      try {
        const translated = await sendApi<BriefTranslation>('/api/my/translate-brief', identity, {
          content: msg.brief.content,
          language: targetLang,
        });
        setBriefTranslations((prev) => ({ ...prev, [key]: translated }));
        setShowingTranslated((prev) => ({ ...prev, [msg.id]: true }));
      } catch (error) {
        setProblem((error as Error).message);
      } finally {
        setTranslatingId(null);
      }
      return;
    }

    if (textTranslations[key]) {
      setShowingTranslated((prev) => ({ ...prev, [msg.id]: true }));
      return;
    }
    setTranslatingId(msg.id);
    setProblem(null);
    try {
      const result = await sendApi<{ text: string; language: string }>('/api/my/translate-text', identity, {
        text: msg.text,
        language: targetLang,
      });
      setTextTranslations((prev) => ({ ...prev, [key]: result.text }));
      setShowingTranslated((prev) => ({ ...prev, [msg.id]: true }));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setTranslatingId(null);
    }
  }

  async function answerPitch(briefId: string, status: 'accepted' | 'declined') {
    setAnsweringBriefId(briefId);
    setProblem(null);
    try {
      const updated = await sendApi<Brief>(`/api/my/requests/${encodeURIComponent(briefId)}/answer`, identity, {
        status,
      });
      setMessages((prev) =>
        prev.map((item) => (item.brief?.id === briefId ? { ...item, brief: updated } : item)),
      );
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setAnsweringBriefId(null);
    }
  }

  const thread = chat.status === 'ready' ? chat.data.thread : loadedThread;

  if (!thread && chat.status === 'loading') {
    return (
      <div className="mx-auto max-w-4xl px-4 pt-5 pb-12 sm:px-8">
        <BackButton onClick={onBack}>Back</BackButton>
        <Message title="Loading conversation…" />
      </div>
    );
  }

  if (!thread && chat.status === 'error') {
    return (
      <div className="mx-auto max-w-4xl px-4 pt-5 pb-12 sm:px-8">
        <BackButton onClick={onBack}>Back</BackButton>
        <Message title="Conversation did not load" text={chat.message} />
        <div className="mt-4">
          <button type="button" onClick={() => setRefreshKey((n) => n + 1)} className={plainButton}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!thread) return null;

  return (
    <div className="mx-auto flex h-full max-w-4xl flex-col px-4 pt-4 pb-4 sm:px-8">
      {/* Chat header with peer info + receiver translation language picker */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-night/15 pb-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to messages"
            className="inline-flex h-10 items-center rounded-xl px-2.5 text-base font-semibold transition-colors hover:bg-indigo-soft/60"
          >
            ← Back
          </button>
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-marigold font-display text-lg font-bold text-indigo-night"
          >
            {getInitials(thread.peerName)}
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-display text-xl leading-tight font-bold sm:text-2xl">{thread.peerName}</h1>
            <p className={`text-sm ${quiet}`}>
              {identity.role === 'creator' ? `Editor · ${thread.editorCity}` : 'Creator'}
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 rounded-xl border border-indigo-night/25 bg-white px-3 py-1.5 text-sm font-semibold">
          <Globe aria-hidden="true" className="size-4 text-indigo-night/70" />
          <span className="hidden sm:inline text-indigo-night/75">Translate to</span>
          <select
            aria-label="Preferred translation language"
            name="chatTranslateLanguage"
            value={targetLang}
            onChange={(event) => changeTargetLang(event.target.value)}
            className="cursor-pointer bg-transparent font-semibold text-indigo-night outline-none"
          >
            {ALL_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Scrollable message stream */}
      <div className="min-h-0 flex-1 overflow-y-auto py-4">
        {!hasLoadedMessages && chat.status === 'loading' ? (
          <div className="py-12 text-center">
            <Message title="Loading messages…" />
          </div>
        ) : !hasLoadedMessages && chat.status === 'error' ? (
          <div className="mx-auto max-w-md py-12 text-center">
            <Message title="Conversation did not load" text={chat.message} />
            <div className="mt-4">
              <button type="button" onClick={() => setRefreshKey((n) => n + 1)} className={plainButton}>
                Try again
              </button>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto max-w-md py-12 text-center">
            <p className="font-display text-2xl font-bold">Say hello to {thread.peerName}</p>
            <p className={`mt-2 text-base ${quiet}`}>
              {identity.role === 'creator'
                ? 'Chat about your video idea, or tap the + button below to attach reference clips or build a structured AI pitch.'
                : 'Messages, reference files, and structured AI pitches from this creator will appear here.'}
            </p>
          </div>
        ) : (
          <ul className="grid gap-3">
            {messages.map((msg) => {
              const isMine = msg.senderRole === identity.role;
              const key = `${msg.id}:${targetLang}`;
              const isTranslated = Boolean(showingTranslated[msg.id]);
              const translatedText = textTranslations[key];
              const translatedBrief = briefTranslations[key];
              const isBusyTranslating = translatingId === msg.id;

              if (msg.kind === 'pitch' && msg.brief) {
                const brief = msg.brief;
                const activeContent = isTranslated && translatedBrief ? translatedBrief.content : brief.content;
                const activeHeadings = isTranslated && translatedBrief ? translatedBrief.headings : null;
                const filledSections = SECTIONS.filter(([secKey]) => activeContent[secKey]?.trim() !== '');

                return (
                  <li key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                    <article
                      className={`${card} w-full max-w-2xl border-indigo-night/25 shadow-xs ${
                        isMine ? 'bg-indigo-soft/40' : 'bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-night/15 pb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-marigold px-3 py-0.5 text-sm font-bold text-indigo-night">
                            <Sparkles aria-hidden="true" className="size-3.5" />
                            AI Pitch Brief
                          </span>
                          <span className="font-display text-xl font-bold tabular-nums">
                            {rupees.format(brief.offerPrice)}
                          </span>
                          <span className={`text-sm ${quiet}`}>
                            · {brief.revisions} {brief.revisions === 1 ? 'revision' : 'revisions'} ·{' '}
                            {brief.paymentMethod === 'upi' ? 'Direct UPI' : 'Wallet'}
                          </span>
                        </div>
                        <StatusLabel status={brief.status} />
                      </div>

                      <dl className="mt-3 grid gap-2.5 text-base">
                        {filledSections.map(([secKey, defaultLabel]) => (
                          <div key={secKey}>
                            <dt className={`text-xs font-semibold uppercase tracking-wide ${quiet}`}>
                              {activeHeadings?.[secKey] ?? defaultLabel}
                            </dt>
                            <dd className="mt-0.5 break-words whitespace-pre-line">{activeContent[secKey]}</dd>
                          </div>
                        ))}
                      </dl>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-indigo-night/15 pt-3">
                        <button
                          type="button"
                          disabled={isBusyTranslating}
                          onClick={() => void toggleTranslateMessage(msg)}
                          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-semibold text-indigo-night transition-colors hover:bg-indigo-soft/70 disabled:opacity-60"
                        >
                          <Globe aria-hidden="true" className="size-4" />
                          {isBusyTranslating
                            ? `Translating to ${targetLang}…`
                            : isTranslated && translatedBrief
                              ? 'Show original (English)'
                              : `Translate to ${targetLang}`}
                        </button>

                        <div className="flex flex-wrap items-center gap-2">
                          {identity.role === 'editor' && brief.status === 'sent' && (
                            <>
                              <button
                                type="button"
                                disabled={answeringBriefId === brief.id}
                                onClick={() => void answerPitch(brief.id, 'accepted')}
                                className={`${mainButton} min-h-10 rounded-xl px-4 text-sm`}
                              >
                                <Check aria-hidden="true" className="size-4" />
                                Accept pitch
                              </button>
                              <button
                                type="button"
                                disabled={answeringBriefId === brief.id}
                                onClick={() => void answerPitch(brief.id, 'declined')}
                                className={`${plainButton} min-h-10 rounded-xl px-4 text-sm`}
                              >
                                Decline
                              </button>
                            </>
                          )}
                          {brief.status === 'accepted' && onOpenRequest && (
                            <button
                              type="button"
                              onClick={() => onOpenRequest(brief.id)}
                              className="text-sm font-semibold underline underline-offset-4 transition-opacity hover:opacity-75"
                            >
                              Open deliveries &amp; payment →
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  </li>
                );
              }

              if (msg.kind === 'attachment' && msg.attachment) {
                const { name, url: rawUrl, mimeType, size } = msg.attachment;
                const url = withChatMediaParams(rawUrl, identity);
                const downloadUrl = withChatMediaParams(rawUrl, identity, name);
                return (
                  <li key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl border p-3 sm:max-w-md ${
                        isMine ? 'border-indigo-night/20 bg-indigo-soft' : 'border-indigo-night/15 bg-white'
                      }`}
                    >
                      {mimeType.startsWith('image/') ? (
                        <a href={url} target="_blank" rel="noreferrer" className="block">
                          <img src={url} alt={name} className="max-h-64 rounded-xl object-cover" />
                        </a>
                      ) : mimeType.startsWith('video/') ? (
                        <video src={url} controls playsInline preload="metadata" className="max-h-72 rounded-xl bg-black" />
                      ) : mimeType.startsWith('audio/') ? (
                        <audio src={url} controls className="w-64 max-w-full" />
                      ) : (
                        <a
                          href={downloadUrl}
                          download={name}
                          className="flex items-center gap-2.5 rounded-xl bg-cream/80 p-2.5 transition-opacity hover:opacity-80"
                        >
                          <FileText aria-hidden="true" className="size-5 shrink-0" />
                          <span className="truncate font-semibold underline underline-offset-2">{name}</span>
                        </a>
                      )}
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <p className={`truncate text-xs ${quiet}`}>
                          {name} · {formatBytes(size)}
                        </p>
                        <a
                          href={downloadUrl}
                          download={name}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/80 px-2.5 py-1 text-xs font-semibold text-indigo-night transition-colors hover:bg-marigold/40"
                        >
                          <Download aria-hidden="true" className="size-3.5" />
                          Download
                        </a>
                      </div>
                    </div>
                  </li>
                );
              }

              return (
                <li key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 sm:max-w-lg ${
                      isMine ? 'bg-indigo-soft text-indigo-night' : 'border border-indigo-night/15 bg-white'
                    }`}
                  >
                    <p className="break-words whitespace-pre-line">
                      {isTranslated && translatedText ? translatedText : msg.text}
                    </p>
                    {!isMine && (
                      <button
                        type="button"
                        disabled={isBusyTranslating}
                        onClick={() => void toggleTranslateMessage(msg)}
                        className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${quiet} hover:text-indigo-night`}
                      >
                        <Globe aria-hidden="true" className="size-3.5" />
                        {isBusyTranslating
                          ? 'Translating…'
                          : isTranslated && translatedText
                            ? 'Show original'
                            : `Translate to ${targetLang}`}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div ref={endRef} />
      </div>

      {problem && (
        <div className="mb-2">
          <Problem>
            <p>{problem}</p>
          </Problem>
        </div>
      )}

      {/* Hidden file input for attachments */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*,audio/*,.pdf,.txt"
        onChange={(event) => void handleFileSelected(event)}
        className="sr-only"
      />

      {/* Bottom composer bar with + action button */}
      <form
        onSubmit={(event) => void sendText(event)}
        className="flex items-center gap-2 border-t border-indigo-night/15 pt-3"
      >
        <div ref={menuRef} className="relative">
          <button
            type="button"
            aria-label="Add attachment or AI pitch"
            aria-expanded={menuOpen}
            disabled={isUploading}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="grid size-12 shrink-0 place-items-center rounded-2xl border border-indigo-night/35 bg-white text-indigo-night transition-colors hover:bg-indigo-soft/60 disabled:opacity-50"
          >
            <Plus aria-hidden="true" className={`size-5 transition-transform ${menuOpen ? 'rotate-45' : ''}`} />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute bottom-full left-0 z-30 mb-2 w-60 rounded-2xl border border-indigo-night/20 bg-white p-1.5 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-base font-semibold text-indigo-night transition-colors hover:bg-indigo-soft/60"
              >
                <Paperclip aria-hidden="true" className="size-4.5 shrink-0" />
                <span>Attach file</span>
              </button>
              {identity.role === 'creator' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowPitchModal(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-base font-semibold text-indigo-night transition-colors hover:bg-indigo-soft/60"
                >
                  <Sparkles aria-hidden="true" className="size-4.5 shrink-0 text-marigold" />
                  <span>Create AI Pitch</span>
                </button>
              )}
            </div>
          )}
        </div>

        <input
          aria-label="Write a message"
          name="chatMessage"
          autoComplete="off"
          maxLength={1500}
          placeholder={isUploading ? 'Uploading attachment…' : `Message ${thread.peerName}…`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={isUploading}
          className="h-12 min-w-0 flex-1 rounded-2xl border border-indigo-night/35 bg-white px-4 text-base text-indigo-night outline-none focus:border-indigo-night"
        />

        <button
          type="submit"
          disabled={isSending || isUploading || text.trim() === ''}
          aria-label="Send message"
          className={`${mainButton} min-h-12 rounded-2xl px-4 text-base`}
        >
          <Send aria-hidden="true" className="size-4.5" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>

      {showPitchModal && (
        <ChatPitchModal
          threadId={threadId}
          editorName={thread.editorName}
          identity={identity}
          onClose={() => setShowPitchModal(false)}
          onSent={(saved) => {
            setShowPitchModal(false);
            setMessages((prev) => [...prev, saved]);
            setHasLoadedMessages(true);
          }}
        />
      )}
    </div>
  );
}

// Two-step AI Pitch modal right inside chat:
// 1. Speak, upload audio, or type messy thoughts in any language.
// 2. Review, edit, add, or remove sections in the structured English brief, set offer & send.
function ChatPitchModal({
  threadId,
  editorName,
  identity,
  onClose,
  onSent,
}: {
  threadId: string;
  editorName: string;
  identity: Identity;
  onClose: () => void;
  onSent: (message: DirectMessage) => void;
}) {
  const [step, setStep] = useState<'idea' | 'review'>('idea');
  const [rawIdea, setRawIdea] = useState('');
  const [speech, setSpeech] = useState<Speech | null>(null);
  const [isDrafting, setIsDrafting] = useState(false);
  const [details, setDetails] = useState<JobDetails | null>(null);
  const [draft, setDraft] = useState<BriefDraft | null>(null);
  const [content, setContent] = useState<BriefContent | null>(null);
  const [offer, setOffer] = useState('1500');
  const [revisions, setRevisions] = useState('3');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('wallet');
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const audioUploadRef = useRef<HTMLInputElement>(null);

  const recorder = useRecorder(
    (blob) => {
      void toSpeech(blob, 'recording')
        .then((converted) => {
          setSpeech(converted);
          setProblem(null);
        })
        .catch((error: Error) => setProblem(error.message));
    },
    (message) => setProblem(message),
  );

  async function handleAudioFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setProblem(null);
    try {
      const converted = await toSpeech(file, 'upload');
      setSpeech(converted);
    } catch (error) {
      setProblem((error as Error).message);
    }
  }

  async function generateBrief(source: 'speech' | 'text') {
    setIsDrafting(true);
    setProblem(null);
    try {
      const payload = source === 'speech' && speech ? speech.wav : { text: rawIdea.trim() };
      const result = await sendApi<{ details: JobDetails; draft: BriefDraft }>(
        `/api/my/chats/${encodeURIComponent(threadId)}/pitch/draft`,
        identity,
        payload,
      );
      setDetails(result.details);
      setDraft(result.draft);
      setContent(
        Object.fromEntries(SECTIONS.map(([key]) => [key, result.draft.sections[key].text])) as BriefContent,
      );
      setStep('review');
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsDrafting(false);
    }
  }

  async function submitPitch(event: FormEvent) {
    event.preventDefault();
    if (!content) return;
    const offerPrice = Number(offer.replace(/[₹,\s]/g, ''));
    const revCount = Number(revisions.trim());
    if (!Number.isInteger(offerPrice) || offerPrice < 1) {
      return setProblem('Enter your offer in whole rupees.');
    }
    if (!Number.isInteger(revCount) || revCount < 0 || revCount > MAX_REVISIONS) {
      return setProblem(`Enter revisions from 0 to ${MAX_REVISIONS}.`);
    }
    if (!content.goal.trim()) {
      return setProblem('Please fill in the Goal section before sending.');
    }

    setIsSending(true);
    setProblem(null);
    try {
      const saved = await sendApi<DirectMessage>(`/api/my/chats/${encodeURIComponent(threadId)}/pitch/send`, identity, {
        details,
        content,
        offerPrice,
        revisions: revCount,
        paymentMethod,
      });
      onSent(saved);
    } catch (error) {
      setProblem((error as Error).message);
      setIsSending(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-pitch-title"
      className="fixed inset-0 z-50 grid place-items-center p-4"
    >
      <button
        type="button"
        aria-label="Close AI pitch dialog"
        tabIndex={-1}
        disabled={isDrafting || isSending}
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-indigo-night/50 backdrop-blur-xs"
      />

      <div className={`${card} relative z-10 max-h-[90dvh] w-full max-w-2xl overflow-y-auto overscroll-contain shadow-2xl`}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 id="chat-pitch-title" className="font-display text-2xl font-bold">
              {step === 'idea' ? `AI Pitch for ${editorName}` : 'Review & edit your English brief'}
            </h2>
            <p className={`text-sm ${quiet}`}>
              {step === 'idea'
                ? 'Speak or type your raw thoughts in any language — AI will structure it into a clear English brief.'
                : 'Verify, add, or remove anything before sending. The editor can translate it into their own language.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={isDrafting || isSending}
            onClick={onClose}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-indigo-soft/70"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        {step === 'idea' ? (
          <div className="grid gap-4">
            {/* Voice / Audio controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {recorder.status === 'recording' ? (
                <button
                  type="button"
                  onClick={recorder.stop}
                  className={`${mainButton} min-h-11 px-4 text-base`}
                >
                  <Square aria-hidden="true" className="size-4" />
                  Stop recording ({Math.floor(recorder.seconds)}s)
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isDrafting}
                  onClick={() => void recorder.start()}
                  className={`${plainButton} min-h-11 px-4 text-base`}
                >
                  <Mic aria-hidden="true" className="size-4.5" />
                  Record voice note
                </button>
              )}

              <input
                ref={audioUploadRef}
                type="file"
                accept="audio/*"
                onChange={(event) => void handleAudioFile(event)}
                className="sr-only"
              />
              <button
                type="button"
                disabled={isDrafting}
                onClick={() => audioUploadRef.current?.click()}
                className={`${plainButton} min-h-11 px-4 text-base`}
              >
                <Upload aria-hidden="true" className="size-4.5" />
                Upload audio
              </button>
            </div>

            {speech && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-night/20 bg-cream/80 p-3">
                <audio src={speech.url} controls className="max-w-full flex-1" />
                <button
                  type="button"
                  disabled={isDrafting}
                  onClick={() => void generateBrief('speech')}
                  className={`${mainButton} min-h-10 px-4 text-sm`}
                >
                  <Sparkles aria-hidden="true" className="size-4" />
                  {isDrafting ? 'Structuring brief…' : 'Use this voice note'}
                </button>
              </div>
            )}

            <label className="block">
              <span className="font-semibold">Or type your raw idea (Hindi, Telugu, English, or mixed)</span>
              <textarea
                name="rawPitchIdea"
                rows={4}
                maxLength={3000}
                placeholder="For example: Mujhe ek 45-second street food reel chahiye, fast cuts, bold yellow captions, energetic music, delivery by Friday…"
                value={rawIdea}
                onChange={(event) => setRawIdea(event.target.value)}
                className={`${fieldBox} py-3`}
              />
            </label>

            {problem && (
              <Problem>
                <p>{problem}</p>
              </Problem>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isDrafting || rawIdea.trim() === ''}
                onClick={() => void generateBrief('text')}
                className={mainButton}
              >
                <Sparkles aria-hidden="true" className="size-5" />
                {isDrafting ? 'Structuring brief…' : 'Turn into structured brief'}
              </button>
              <button type="button" disabled={isDrafting} onClick={onClose} className={plainButton}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          content && (
            <form onSubmit={(event) => void submitPitch(event)} className="grid gap-4">
              {SECTIONS.map(([key, label]) => (
                <label key={key} className="block">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{label}</span>
                    {draft?.sections[key]?.isSuggested && (
                      <span className="rounded-full bg-indigo-soft px-2 py-0.5 text-xs font-semibold">
                        AI suggested
                      </span>
                    )}
                  </div>
                  <textarea
                    name={`pitch-${key}`}
                    rows={key === 'goal' ? 3 : 2}
                    maxLength={MAX_SECTION}
                    value={content[key]}
                    onChange={(event) =>
                      setContent((prev) => (prev ? { ...prev, [key]: event.target.value } : prev))
                    }
                    className={`${fieldBox} py-2 text-base`}
                  />
                </label>
              ))}

              <div className="grid gap-3 border-t border-indigo-night/15 pt-4 sm:grid-cols-3">
                <label className="block">
                  <span className="text-sm font-semibold">Offer price (₹)</span>
                  <input
                    name="pitchOffer"
                    required
                    inputMode="numeric"
                    value={offer}
                    onChange={(event) => setOffer(event.target.value)}
                    className={fieldBox}
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-semibold">Revisions</span>
                  <input
                    name="pitchRevisions"
                    required
                    inputMode="numeric"
                    value={revisions}
                    onChange={(event) => setRevisions(event.target.value)}
                    className={fieldBox}
                  />
                </label>
                <div className="block">
                  <span className="text-sm font-semibold">Payment</span>
                  <div className="mt-1 flex gap-1.5">
                    {(['wallet', 'upi'] as const).map((method) => (
                      <button
                        key={method}
                        type="button"
                        aria-pressed={paymentMethod === method}
                        onClick={() => setPaymentMethod(method)}
                        className="min-h-13 flex-1 rounded-2xl border border-indigo-night/35 bg-white px-2 text-sm font-semibold transition-colors aria-pressed:border-indigo-night aria-pressed:bg-indigo-soft"
                      >
                        {method === 'wallet' ? 'Wallet' : 'UPI'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {problem && (
                <Problem>
                  <p>{problem}</p>
                </Problem>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <button type="submit" disabled={isSending} className={mainButton}>
                  <Send aria-hidden="true" className="size-4.5" />
                  {isSending ? 'Sending pitch…' : 'Send pitch in chat'}
                </button>
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => setStep('idea')}
                  className={plainButton}
                >
                  Back to idea
                </button>
              </div>
            </form>
          )
        )}
      </div>
    </div>
  );
}
