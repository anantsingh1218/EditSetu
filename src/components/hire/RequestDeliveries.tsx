import { Check, Clock, Download, Pin } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { Delivery, DeliveryComment, PaymentStatus } from '../../types.ts';
import { useApi } from '../../useApi.ts';
import { Icon } from '../Icon.tsx';
import { Problem, fieldBox, mainButton, plainButton, quiet } from '../parts.tsx';
import { RequestReview } from './RequestReview.tsx';

interface Props {
  briefId: string;
  maxRevisions: number;
  paymentStatus?: PaymentStatus;
  identity: Identity;
  onApproved?: () => void;
}

const DELIVERY_LABELS = {
  submitted: ['Waiting for review', 'border border-indigo-night/50'],
  revision_requested: ['Revision requested', 'bg-indigo-soft'],
  approved: ['Approved — Complete', 'bg-marigold'],
} as const;

function withAuthMediaParams(url: string, identity: Identity, download = false): string {
  const params = new URLSearchParams();
  if (download) params.set('download', '1');
  if (identity.id) {
    params.set('demoRole', identity.role);
    params.set('demoUid', identity.id);
  }
  const query = params.toString();
  if (!query) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${query}`;
}

export function formatTimecode(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

// Draft video delivery, frame-accurate timestamped review, and revision tracking.
export function RequestDeliveries({ briefId, maxRevisions, paymentStatus, identity, onApproved }: Props) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [revisionText, setRevisionText] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);

  const deliveries = useApi<Delivery[]>(
    `/api/my/requests/${encodeURIComponent(briefId)}/deliveries`,
    identity,
    refreshKey,
  );

  const list = deliveries.status === 'ready' ? deliveries.data : [];
  const revisionsUsed = list.filter((item) => item.status === 'revision_requested').length;
  const isApproved = list.some((item) => item.status === 'approved');
  const canRequestRevision = revisionsUsed < maxRevisions;

  async function uploadDraft(event: FormEvent) {
    event.preventDefault();
    if (!file) return setProblem('Choose an MP4 draft video to upload.');
    if (file.size > 25 * 1024 * 1024) return setProblem('Draft video must be 25 MB or smaller.');

    setIsUploading(true);
    setProblem(null);
    try {
      const mp4 = new Blob([file], { type: 'video/mp4' });
      const query = note.trim() ? `?note=${encodeURIComponent(note.trim())}` : '';
      await sendApi<Delivery>(`/api/my/requests/${encodeURIComponent(briefId)}/deliveries${query}`, identity, mp4);
      setFile(null);
      setNote('');
      setRefreshKey((n) => n + 1);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsUploading(false);
    }
  }

  async function review(deliveryId: string, decision: 'approved' | 'revision_requested') {
    setReviewingId(deliveryId);
    setProblem(null);
    try {
      await sendApi<Delivery>(
        `/api/my/requests/${encodeURIComponent(briefId)}/deliveries/${encodeURIComponent(deliveryId)}/review`,
        identity,
        { decision, revisionNote: decision === 'revision_requested' ? revisionText[deliveryId] ?? '' : undefined },
      );
      setRefreshKey((n) => n + 1);
      if (decision === 'approved') onApproved?.();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <section aria-label="Deliveries" className="mt-5 border-t border-indigo-night/15 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold">Deliveries</h3>
          <p className={`text-base tabular-nums ${quiet}`}>
            {revisionsUsed} of {maxRevisions} {maxRevisions === 1 ? 'revision' : 'revisions'} used
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRefreshKey((n) => n + 1)}
          className={`${plainButton} min-h-10 px-3 text-base`}
        >
          <Icon name="refresh" className="size-5" />
          Refresh
        </button>
      </div>

      {problem && (
        <Problem>
          <p>{problem}</p>
        </Problem>
      )}

      {identity.role === 'editor' && !isApproved && (
        <form
          onSubmit={(event) => void uploadDraft(event)}
          className="mt-4 grid gap-3 rounded-2xl border border-indigo-night/15 bg-cream p-4"
        >
          <p className="font-semibold">Upload a draft MP4</p>
          <label className="block">
            <span className="text-base font-semibold">Note for creator</span>
            <span className={`text-base ${quiet}`}> (optional)</span>
            <input
              name="deliveryNote"
              autoComplete="off"
              maxLength={300}
              placeholder="For example: First cut with bold captions…"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className={fieldBox}
            />
          </label>
          <label className="block">
            <span className="text-base font-semibold">Draft video (.mp4, up to 25 MB)</span>
            <input
              name="deliveryFile"
              type="file"
              accept="video/mp4,.mp4"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className={`${fieldBox} py-2.5`}
            />
          </label>
          <div>
            <button type="submit" disabled={isUploading || !file} className={mainButton}>
              <Icon name="upload" />
              {isUploading ? 'Uploading…' : 'Upload draft'}
            </button>
          </div>
        </form>
      )}

      <div className="mt-4 grid gap-4">
        {deliveries.status === 'loading' && <p className={quiet}>Loading deliveries…</p>}
        {deliveries.status === 'error' && <p className={quiet}>{deliveries.message}</p>}
        {deliveries.status === 'ready' && list.length === 0 && (
          <p className={quiet}>
            {identity.role === 'editor' ? 'No drafts uploaded yet.' : 'No drafts delivered yet.'}
          </p>
        )}
        {[...list].reverse().map((item) => (
          <DeliveryCard
            key={item.id}
            item={item}
            briefId={briefId}
            identity={identity}
            paymentStatus={paymentStatus}
            canRequestRevision={canRequestRevision}
            revisionsLeft={maxRevisions - revisionsUsed}
            reviewingId={reviewingId}
            revisionNoteText={revisionText[item.id] ?? ''}
            onRevisionNoteChange={(val) => setRevisionText({ ...revisionText, [item.id]: val })}
            onReview={(decision) => void review(item.id, decision)}
            onRefresh={() => setRefreshKey((n) => n + 1)}
          />
        ))}
      </div>
      {isApproved && <RequestReview briefId={briefId} identity={identity} />}
    </section>
  );
}

// Interactive video review card with clickable timeline markers and frame-locked checklist notes.
function DeliveryCard({
  item,
  briefId,
  identity,
  paymentStatus,
  canRequestRevision,
  revisionsLeft,
  reviewingId,
  revisionNoteText,
  onRevisionNoteChange,
  onReview,
  onRefresh,
}: {
  item: Delivery;
  briefId: string;
  identity: Identity;
  paymentStatus?: PaymentStatus;
  canRequestRevision: boolean;
  revisionsLeft: number;
  reviewingId: string | null;
  revisionNoteText: string;
  onRevisionNoteChange: (value: string) => void;
  onReview: (decision: 'approved' | 'revision_requested') => void;
  onRefresh: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [comments, setComments] = useState<DeliveryComment[]>(item.comments ?? []);
  const [noteInput, setNoteInput] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  // Sync with fresh server data when parent refreshes.
  const serverComments = item.comments ?? [];
  if (
    serverComments.length !== comments.length ||
    serverComments.some((sc, idx) => sc.id !== comments[idx]?.id || sc.resolved !== comments[idx]?.resolved)
  ) {
    setComments(serverComments);
  }

  const [label, look] = DELIVERY_LABELS[item.status];
  const canDownloadFinal = item.status === 'approved' && paymentStatus === 'paid';
  const resolvedCount = comments.filter((c) => c.resolved).length;

  function jumpTo(seconds: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = seconds;
    setCurrentTime(seconds);
    video.pause();
  }

  async function addPinnedNote(event: FormEvent) {
    event.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed || isSavingNote) return;
    const timestampSeconds = videoRef.current?.currentTime ?? currentTime;
    setIsSavingNote(true);
    setNoteError(null);
    try {
      const saved = await sendApi<DeliveryComment>(
        `/api/my/requests/${encodeURIComponent(briefId)}/deliveries/${encodeURIComponent(item.id)}/comments`,
        identity,
        { timestampSeconds, text: trimmed },
      );
      setNoteInput('');
      setComments((prev) =>
        [...prev, saved].sort((a, b) => a.timestampSeconds - b.timestampSeconds || a.createdAt.localeCompare(b.createdAt)),
      );
      onRefresh();
    } catch (error) {
      setNoteError((error as Error).message);
    } finally {
      setIsSavingNote(false);
    }
  }

  async function toggleResolved(comment: DeliveryComment) {
    setTogglingId(comment.id);
    setNoteError(null);
    try {
      const updated = await sendApi<DeliveryComment>(
        `/api/my/requests/${encodeURIComponent(briefId)}/deliveries/${encodeURIComponent(item.id)}/comments/${encodeURIComponent(comment.id)}/resolve`,
        identity,
        { resolved: !comment.resolved },
      );
      setComments((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      onRefresh();
    } catch (error) {
      setNoteError((error as Error).message);
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="grid gap-4 rounded-2xl border border-indigo-night/15 bg-cream p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-xl font-bold tabular-nums">Draft v{item.version}</p>
        <span className={`inline-block rounded-full px-3 py-0.5 text-base font-semibold ${look}`}>{label}</span>
      </div>
      {item.note && <p className="break-words">{item.note}</p>}

      {/* Video player + clickable timeline marker strip */}
      <div className="mx-auto w-full max-w-64">
        <video
          ref={videoRef}
          src={withAuthMediaParams(item.videoUrl, identity)}
          aria-label={`Draft version ${item.version}`}
          controls
          controlsList={canDownloadFinal ? undefined : 'nodownload'}
          playsInline
          preload="metadata"
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
          onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          onSeeked={(event) => setCurrentTime(event.currentTarget.currentTime)}
          className="aspect-[9/16] w-full rounded-2xl bg-indigo-night"
        />

        {duration > 0 && comments.length > 0 && (
          <div
            aria-label="Timestamped comment markers"
            className="relative mt-2 h-5 w-full rounded-full bg-indigo-soft/80"
          >
            {comments.map((comment) => {
              const pct = Math.min(96, Math.max(4, (comment.timestampSeconds / duration) * 100));
              return (
                <button
                  key={comment.id}
                  type="button"
                  title={`${formatTimecode(comment.timestampSeconds)} — ${comment.text}`}
                  aria-label={`Jump to ${formatTimecode(comment.timestampSeconds)}: ${comment.text}`}
                  onClick={() => jumpTo(comment.timestampSeconds)}
                  style={{ left: `${pct}%` }}
                  className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-xs transition-transform hover:scale-125 ${
                    comment.resolved ? 'bg-indigo-night/40' : 'bg-marigold'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Frame-accurate timestamped review panel */}
      <div className="grid gap-3 rounded-2xl border border-indigo-night/15 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Pin aria-hidden="true" className="size-4 text-marigold" />
            <h4 className="font-display text-base font-bold">Timestamped review notes</h4>
          </div>
          {comments.length > 0 && (
            <span className={`text-xs font-semibold tabular-nums ${quiet}`}>
              {resolvedCount} of {comments.length} resolved
            </span>
          )}
        </div>

        {/* Add pinned note at current playback second (auto-pauses video on focus) */}
        <form onSubmit={(event) => void addPinnedNote(event)} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-indigo-night/30 bg-cream/60 px-3 focus-within:border-indigo-night">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-marigold/40 px-2 py-0.5 text-xs font-bold tabular-nums text-indigo-night">
              <Clock aria-hidden="true" className="size-3" />
              {formatTimecode(currentTime)}
            </span>
            <input
              aria-label={`Add note at ${formatTimecode(currentTime)}`}
              name={`comment-${item.id}`}
              autoComplete="off"
              maxLength={500}
              placeholder="Pin a note at this timestamp…"
              value={noteInput}
              onFocus={() => videoRef.current?.pause()}
              onChange={(event) => setNoteInput(event.target.value)}
              className="h-10 min-w-0 flex-1 bg-transparent text-sm text-indigo-night outline-none placeholder:text-indigo-night/55"
            />
          </div>
          <button
            type="submit"
            disabled={isSavingNote || noteInput.trim() === ''}
            className={`${mainButton} min-h-10 shrink-0 rounded-xl px-4 text-sm`}
          >
            {isSavingNote ? 'Pinning…' : `Pin @ ${formatTimecode(currentTime)}`}
          </button>
        </form>

        {noteError && (
          <Problem>
            <p>{noteError}</p>
          </Problem>
        )}

        {comments.length > 0 && (
          <ul className="grid gap-2 divide-y divide-indigo-night/10">
            {comments.map((comment) => (
              <li key={comment.id} className="flex items-start gap-2.5 pt-2 first:pt-0">
                <button
                  type="button"
                  onClick={() => jumpTo(comment.timestampSeconds)}
                  className="mt-0.5 inline-flex shrink-0 items-center rounded-lg bg-marigold/40 px-2 py-0.5 text-xs font-bold tabular-nums text-indigo-night transition-colors hover:bg-marigold"
                >
                  {formatTimecode(comment.timestampSeconds)}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`break-words text-sm ${comment.resolved ? 'line-through opacity-55' : ''}`}>
                    {comment.text}
                  </p>
                  <p className={`text-xs capitalize ${quiet}`}>{comment.authorRole}</p>
                </div>
                <button
                  type="button"
                  disabled={togglingId === comment.id}
                  onClick={() => void toggleResolved(comment)}
                  aria-pressed={comment.resolved}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors ${
                    comment.resolved
                      ? 'border-indigo-night/30 bg-indigo-soft text-indigo-night'
                      : 'border-indigo-night/25 bg-white text-indigo-night/80 hover:bg-indigo-soft/50'
                  }`}
                >
                  <Check aria-hidden="true" className="size-3.5" />
                  {comment.resolved ? 'Resolved' : 'Resolve'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {item.status !== 'approved' && (
        <p className={`text-sm ${quiet}`}>
          Preview only — full video download unlocks once approved and paid.
          {item.status === 'submitted' ? ' Auto-approves & pays editor after 72 hours if no response.' : ''}
        </p>
      )}
      {item.status === 'approved' && !canDownloadFinal && (
        <p className="rounded-xl border border-marigold bg-white px-3.5 py-2.5 text-sm font-semibold">
          Draft approved — complete payment in Brief &amp; Pay so funds reach the editor and your final download unlocks.
        </p>
      )}
      {canDownloadFinal && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-marigold/25 px-3.5 py-2.5">
          <span className="text-sm font-semibold">Payment reached editor — final video unlocked.</span>
          <a
            href={withAuthMediaParams(item.videoUrl, identity, true)}
            download
            className={`${mainButton} min-h-10 rounded-xl px-4 text-sm`}
          >
            <Download aria-hidden="true" className="size-4" />
            Download final video
          </a>
        </div>
      )}
      {item.revisionNote && (
        <div className="rounded-xl border border-indigo-night/15 bg-white p-3">
          <p className={`text-sm font-semibold ${quiet}`}>Creator revision notes</p>
          <p className="mt-0.5 break-words whitespace-pre-line">{item.revisionNote}</p>
        </div>
      )}
      {identity.role === 'creator' && item.status === 'submitted' && (
        <div className="grid gap-3 pt-1">
          <button
            type="button"
            disabled={reviewingId === item.id}
            onClick={() => onReview('approved')}
            className={mainButton}
          >
            <Icon name="check" />
            {reviewingId === item.id ? 'Saving…' : 'Approve final video'}
          </button>
          {canRequestRevision ? (
            <div className="grid gap-2">
              <label htmlFor={`rev-${item.id}`} className="text-base font-semibold">
                Or request a revision ({revisionsLeft} left)
              </label>
              <textarea
                id={`rev-${item.id}`}
                name="revisionNote"
                rows={2}
                maxLength={500}
                placeholder="Summarize the changes needed (your pinned timestamps are saved above)…"
                value={revisionNoteText}
                onChange={(event) => onRevisionNoteChange(event.target.value)}
                className={`${fieldBox} py-2.5`}
              />
              <div>
                <button
                  type="button"
                  disabled={reviewingId === item.id || revisionNoteText.trim() === ''}
                  onClick={() => onReview('revision_requested')}
                  className={plainButton}
                >
                  Request revision
                </button>
              </div>
            </div>
          ) : (
            <p className={quiet}>No revisions left on this brief.</p>
          )}
        </div>
      )}
    </div>
  );
}
