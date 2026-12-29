import { useState, type FormEvent } from 'react';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { Review } from '../../types.ts';
import { useApi } from '../../useApi.ts';
import { Icon } from '../Icon.tsx';
import { Problem, fieldBox, mainButton, plainButton, quiet } from '../parts.tsx';

interface Props {
  briefId: string;
  identity: Identity;
}

const STARS = [1, 2, 3, 4, 5] as const;

export function starsText(rating: number): string {
  return '★'.repeat(rating) + '☆'.repeat(5 - rating);
}

// Shown once the final video delivery is approved.
export function RequestReview({ briefId, identity }: Props) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const saved = useApi<{ review: Review | null }>(
    `/api/my/requests/${encodeURIComponent(briefId)}/review`,
    identity,
    refreshKey,
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setProblem(null);
    try {
      await sendApi<Review>(`/api/my/requests/${encodeURIComponent(briefId)}/review`, identity, {
        rating,
        comment: comment.trim(),
      });
      setRefreshKey((n) => n + 1);
    } catch (error) {
      setProblem((error as Error).message);
      setIsSaving(false);
    }
  }

  if (saved.status !== 'ready') return null;

  if (saved.data.review) {
    const { review } = saved.data;
    return (
      <div className="mt-4 rounded-2xl border border-indigo-night/15 bg-cream p-4">
        <p className="font-semibold">
          Verified review · <span aria-label={`${review.rating} out of 5 stars`}>{starsText(review.rating)}</span>
        </p>
        {review.comment && <p className="mt-1 break-words whitespace-pre-line">{review.comment}</p>}
      </div>
    );
  }

  if (identity.role !== 'creator') return null;

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-4 grid gap-3 rounded-2xl border border-indigo-night/15 bg-cream p-4">
      <h4 className="font-display text-xl font-bold">Rate this editor</h4>
      <fieldset>
        <legend className="text-base font-semibold">Rating</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {STARS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={rating === value}
              onClick={() => setRating(value)}
              className={`${plainButton} min-h-11 px-3 text-base tabular-nums aria-pressed:border-indigo-night aria-pressed:bg-marigold`}
            >
              {value} ★
            </button>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="text-base font-semibold">Review</span>
        <span className={`text-base ${quiet}`}> (optional)</span>
        <textarea
          name="reviewComment"
          rows={2}
          maxLength={500}
          placeholder="How was the pacing, communication, and turnaround?…"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          className={`${fieldBox} py-2.5`}
        />
      </label>
      {problem && (
        <Problem>
          <p>{problem}</p>
        </Problem>
      )}
      <div>
        <button type="submit" disabled={isSaving} className={mainButton}>
          <Icon name="check" />
          {isSaving ? 'Submitting…' : 'Submit review'}
        </button>
      </div>
    </form>
  );
}
