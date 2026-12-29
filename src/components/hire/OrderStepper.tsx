import { CalendarClock, Check, XCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { todayInIndia } from '../../dates.ts';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { Brief } from '../../types.ts';
import { Problem, fieldBox, mainButton, plainButton, quiet } from '../parts.tsx';

interface Props {
  brief: Brief;
  identity: Identity;
  onUpdated: (brief: Brief) => void;
}

// Visual 4-step order tracker with deadline extension requests and creator cancel + automatic refund.
export function OrderStepper({ brief, identity, onUpdated }: Props) {
  const [showExtendForm, setShowExtendForm] = useState(false);
  const [requestedDeadline, setRequestedDeadline] = useState(brief.deadlineDate || todayInIndia());
  const [reason, setReason] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (brief.status !== 'accepted' && brief.status !== 'cancelled') return null;

  const isFunded =
    brief.paymentStatus === 'escrow_held' ||
    brief.paymentStatus === 'upi_submitted' ||
    brief.paymentStatus === 'paid';
  const isPaid = brief.paymentStatus === 'paid';
  const isCancelled = brief.status === 'cancelled';

  const steps = [
    { label: 'Funded', done: isFunded },
    { label: 'Editing', done: isPaid },
    { label: `Review (${brief.revisions} max)`, done: isPaid },
    { label: 'Paid & Unlocked', done: isPaid },
  ];

  async function submitExtension(event: FormEvent) {
    event.preventDefault();
    setIsBusy(true);
    setProblem(null);
    try {
      const updated = await sendApi<Brief>(`/api/my/requests/${encodeURIComponent(brief.id)}/extension`, identity, {
        requestedDeadline,
        reason: reason.trim(),
      });
      setShowExtendForm(false);
      setReason('');
      onUpdated(updated);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  async function answerExtension(decision: 'approved' | 'declined') {
    setIsBusy(true);
    setProblem(null);
    try {
      const updated = await sendApi<Brief>(
        `/api/my/requests/${encodeURIComponent(brief.id)}/extension/answer`,
        identity,
        { decision },
      );
      onUpdated(updated);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  async function cancelOrder() {
    setIsBusy(true);
    setProblem(null);
    try {
      const updated = await sendApi<Brief>(`/api/my/requests/${encodeURIComponent(brief.id)}/cancel`, identity, {});
      setConfirmCancel(false);
      onUpdated(updated);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section aria-label="Order progress" className="mt-4 rounded-2xl border border-indigo-night/15 bg-cream/70 p-4">
      {isCancelled ? (
        <div className="flex items-center gap-2 font-semibold text-indigo-night">
          <XCircle aria-hidden="true" className="size-5 shrink-0" />
          <p>
            Order cancelled.
            {brief.paymentStatus === 'refunded' ? ' Full wallet payment has been refunded automatically.' : ''}
          </p>
        </div>
      ) : (
        <>
          {/* 4-step visual progress bar */}
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {steps.map((step, index) => (
              <li
                key={step.label}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold sm:text-sm ${
                  step.done
                    ? 'border-indigo-night/30 bg-marigold/35 text-indigo-night'
                    : 'border-indigo-night/15 bg-white text-indigo-night/70'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    step.done ? 'bg-indigo-night text-cream' : 'bg-indigo-soft text-indigo-night'
                  }`}
                >
                  {step.done ? <Check className="size-3" /> : index + 1}
                </span>
                <span className="truncate">{step.label}</span>
              </li>
            ))}
          </ol>

          {/* Pending deadline extension banner */}
          {brief.extensionRequest?.status === 'pending' && (
            <div className="mt-3 rounded-xl border border-marigold bg-white p-3">
              <p className="text-sm font-bold">
                Deadline extension requested → {brief.extensionRequest.requestedDeadline}
              </p>
              <p className={`mt-0.5 text-sm ${quiet}`}>{brief.extensionRequest.reason}</p>
              {identity.role === 'creator' && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void answerExtension('approved')}
                    className={`${mainButton} min-h-9 rounded-xl px-3.5 text-sm`}
                  >
                    Approve new deadline
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void answerExtension('declined')}
                    className={`${plainButton} min-h-9 rounded-xl px-3.5 text-sm`}
                  >
                    Decline
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Action row for active unpaid orders */}
          {!isPaid && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className={`inline-flex items-center gap-1.5 ${quiet}`}>
                <CalendarClock aria-hidden="true" className="size-4" />
                Deadline: {brief.deadlineDate || brief.content.deadline || 'Not set'}
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {identity.role === 'editor' && !showExtendForm && (
                  <button
                    type="button"
                    onClick={() => setShowExtendForm(true)}
                    className="font-semibold underline underline-offset-4 transition-opacity hover:opacity-75"
                  >
                    Request deadline extension
                  </button>
                )}

                {identity.role === 'creator' && !confirmCancel && (
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    className={`font-semibold underline underline-offset-4 transition-opacity hover:opacity-75 ${quiet}`}
                  >
                    Cancel order &amp; refund
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Editor extension form */}
          {identity.role === 'editor' && showExtendForm && (
            <form onSubmit={(event) => void submitExtension(event)} className="mt-3 grid gap-2.5 rounded-xl bg-white p-3">
              <label className="block">
                <span className="text-sm font-semibold">Proposed new deadline</span>
                <input
                  type="date"
                  name="requestedDeadline"
                  required
                  min={todayInIndia()}
                  value={requestedDeadline}
                  onChange={(event) => setRequestedDeadline(event.target.value)}
                  className={`${fieldBox} min-h-10 text-sm`}
                />
              </label>
              <label className="block">
                <span className="text-sm font-semibold">Reason</span>
                <input
                  name="extensionReason"
                  required
                  minLength={3}
                  maxLength={300}
                  placeholder="For example: Adding extra color grading as discussed in chat…"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className={`${fieldBox} min-h-10 text-sm`}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={isBusy} className={`${mainButton} min-h-9 rounded-xl px-4 text-sm`}>
                  {isBusy ? 'Sending…' : 'Send request'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setShowExtendForm(false)}
                  className={`${plainButton} min-h-9 rounded-xl px-3.5 text-sm`}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Creator cancel & refund confirmation */}
          {identity.role === 'creator' && confirmCancel && (
            <div className="mt-3 rounded-xl border border-marigold bg-white p-3">
              <p className="text-sm font-semibold">
                Cancel this order? If you paid from your wallet, the full amount will be refunded automatically.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void cancelOrder()}
                  className={`${mainButton} min-h-9 rounded-xl px-4 text-sm`}
                >
                  {isBusy ? 'Cancelling…' : 'Confirm cancel & refund'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmCancel(false)}
                  className={`${plainButton} min-h-9 rounded-xl px-3.5 text-sm`}
                >
                  Keep order
                </button>
              </div>
            </div>
          )}

          {problem && (
            <Problem>
              <p>{problem}</p>
            </Problem>
          )}
        </>
      )}
    </section>
  );
}
