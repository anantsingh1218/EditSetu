import { useEffect, useRef, useState, type FormEvent, type SyntheticEvent } from 'react';
import { getPosterUrl } from '../browse.ts';
import type { Identity } from '../identity.ts';
import { sendApi } from '../sendApi.ts';
import type { Editor, EditorReviews, Reel } from '../types.ts';
import { useApi } from '../useApi.ts';
import { EditorDetails } from './EditorDetails.tsx';
import { starsText } from './hire/RequestReview.tsx';
import { Icon } from './Icon.tsx';
import { BackButton, Problem, card, fieldBox, linkButton, mainButton, pageTitle, plainButton, quiet } from './parts.tsx';

interface Props {
  editor: Editor;
  reels: Reel[];
  identity: Identity;
  onHire: () => void;
  onBack: () => void;
}

// Keeps to one playing video at a time.
function pauseOthers(event: SyntheticEvent<HTMLVideoElement>) {
  for (const video of document.querySelectorAll('video')) {
    if (video !== event.currentTarget) video.pause();
  }
}

// An editor's profile, as a creator sees it.
export function EditorProfile({ editor, reels, identity, onHire, onBack }: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const reviews = useApi<EditorReviews>(`/api/editors/${encodeURIComponent(editor.id)}/reviews`, identity);
  const [reportReason, setReportReason] = useState('');
  const [isReporting, setIsReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Move keyboard and screen reader focus to the new screen.
  useEffect(() => titleRef.current?.focus(), []);

  async function submitReport(event: FormEvent) {
    event.preventDefault();
    setIsReporting(true);
    setReportError(null);
    try {
      await sendApi('/api/reports', identity, {
        targetType: 'editor',
        targetId: editor.id,
        reason: reportReason.trim(),
      });
      setReported(true);
      setReportReason('');
    } catch (error) {
      setReportError((error as Error).message);
    } finally {
      setIsReporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-3 pb-12 sm:px-8 lg:pt-8">
      <BackButton onClick={onBack}>Back to edits</BackButton>
      <h1 ref={titleRef} tabIndex={-1} className={`mb-5 ${pageTitle} outline-none`}>
        {editor.name}
      </h1>
      <div className="grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-12">
        <div className="grid gap-6">
          <EditorDetails
            editor={editor}
            action={
              <button
                type="button"
                disabled={!editor.available}
                onClick={onHire}
                className={`${mainButton} min-h-11 px-5 text-base`}
              >
                <Icon name="chat" className="size-5" />
                {editor.available ? 'Message editor' : 'Currently busy'}
              </button>
            }
          />
          {reviews.status === 'ready' && reviews.data.count > 0 && (
            <section className={card}>
              <h2 className="text-2xl">
                Verified reviews ·{' '}
                <span className="tabular-nums">
                  {reviews.data.averageRating} ★ ({reviews.data.count})
                </span>
              </h2>
              <ul className="mt-4 grid gap-3 divide-y divide-indigo-night/15">
                {[...reviews.data.reviews].reverse().map((review) => (
                  <li key={review.id} className="pt-3 first:pt-0">
                    <p className="font-semibold" aria-label={`${review.rating} out of 5 stars`}>
                      {starsText(review.rating)}
                    </p>
                    {review.comment && <p className="mt-1 break-words whitespace-pre-line">{review.comment}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {reviews.status === 'ready' && reviews.data.count === 0 && (
            <p className={quiet}>No verified reviews yet.</p>
          )}
          <details className="mt-2">
            <summary className={`${linkButton} cursor-pointer text-base ${quiet}`}>Report stolen work or issue</summary>
            {reported ? (
              <p role="status" className="mt-2 rounded-2xl border border-indigo-night/15 bg-indigo-soft px-4 py-3 font-semibold">
                Thanks — your report has been logged for moderation.
              </p>
            ) : (
              <form onSubmit={(event) => void submitReport(event)} className={`${card} mt-2 grid gap-3`}>
                <label className="block">
                  <span className="text-base font-semibold">What is the issue?</span>
                  <textarea
                    name="reportReason"
                    required
                    minLength={5}
                    maxLength={500}
                    rows={2}
                    placeholder="For example: Edit belongs to another creator, or misleading details…"
                    value={reportReason}
                    onChange={(event) => setReportReason(event.target.value)}
                    className={`${fieldBox} py-2.5`}
                  />
                </label>
                {reportError && (
                  <Problem>
                    <p>{reportError}</p>
                  </Problem>
                )}
                <div>
                  <button type="submit" disabled={isReporting || reportReason.trim().length < 5} className={plainButton}>
                    {isReporting ? 'Sending…' : 'Submit report'}
                  </button>
                </div>
              </form>
            )}
          </details>
        </div>
        <section>
          <h2 className="mb-4 text-3xl">Edits</h2>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {reels.map((reel) => (
              <li key={reel.id}>
                <video
                  src={reel.videoUrl}
                  poster={getPosterUrl(reel.videoUrl)}
                  aria-label={reel.title}
                  controls
                  muted
                  playsInline
                  preload="metadata"
                  onPlay={pauseOthers}
                  className="aspect-[9/16] w-full rounded-2xl bg-indigo-night"
                />
                <p className="mt-2 break-words font-semibold">{reel.title}</p>
                {reel.verification?.status === 'verified' && (
                  <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-marigold px-2.5 py-0.5 text-sm font-semibold text-indigo-night">
                    <Icon name="check" className="size-4" />
                    Verified work
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
