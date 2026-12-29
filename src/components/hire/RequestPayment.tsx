import { useState, type FormEvent } from 'react';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { Brief, PaymentStatus } from '../../types.ts';
import { rupees } from '../EditorDetails.tsx';
import { Icon } from '../Icon.tsx';
import { Problem, fieldBox, mainButton, plainButton, quiet } from '../parts.tsx';

interface Props {
  brief: Brief;
  identity: Identity;
  onUpdated: (brief: Brief) => void;
}

const PAYMENT_BADGES: Record<PaymentStatus, [label: string, look: string]> = {
  unpaid: ['Unpaid', 'border border-indigo-night/50'],
  escrow_held: ['Payment held', 'bg-indigo-soft'],
  upi_submitted: ['UPI sent — awaiting editor confirmation', 'bg-indigo-soft'],
  paid: ['Paid', 'bg-marigold'],
  refunded: ['Refunded', 'border border-indigo-night/50'],
};

function buildUpiUrl(upiId: string, editorName: string, amount: number): string {
  const params = new URLSearchParams({
    pa: upiId,
    pn: editorName,
    am: String(amount),
    cu: 'INR',
    tn: 'EditSetu project',
  });
  return `upi://pay?${params.toString()}`;
}

// Handles both Wallet and Direct UPI payments on an accepted request.
export function RequestPayment({ brief, identity, onUpdated }: Props) {
  const status: PaymentStatus = brief.paymentStatus ?? 'unpaid';
  const [mode, setMode] = useState<'wallet' | 'upi'>(brief.paymentMethod ?? 'wallet');
  const [utr, setUtr] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [label, look] = PAYMENT_BADGES[status];

  async function lockEscrow() {
    setIsBusy(true);
    setProblem(null);
    try {
      onUpdated(await sendApi<Brief>(`/api/my/requests/${encodeURIComponent(brief.id)}/escrow`, identity, {}));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  async function submitUpi(event: FormEvent) {
    event.preventDefault();
    setIsBusy(true);
    setProblem(null);
    try {
      onUpdated(
        await sendApi<Brief>(`/api/my/requests/${encodeURIComponent(brief.id)}/upi`, identity, {
          reference: utr.trim(),
        }),
      );
      setUtr('');
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  async function confirmUpi() {
    setIsBusy(true);
    setProblem(null);
    try {
      onUpdated(await sendApi<Brief>(`/api/my/requests/${encodeURIComponent(brief.id)}/upi/confirm`, identity, {}));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section aria-label="Payment" className="mt-5 border-t border-indigo-night/15 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xl font-bold tabular-nums">Payment · {rupees.format(brief.offerPrice)}</h3>
        <span className={`inline-block rounded-full px-3 py-0.5 text-base font-semibold ${look}`}>{label}</span>
      </div>

      {status === 'escrow_held' && (
        <p className={`mt-2 ${quiet}`}>
          {rupees.format(brief.offerPrice)} is held from your wallet and releases automatically to {brief.editorName}{' '}
          once the creator approves the final video.
        </p>
      )}

      {status === 'paid' && (
        <p className={`mt-2 ${quiet}`}>
          {brief.upiReference
            ? `Direct UPI payment confirmed (UTR: ${brief.upiReference}).`
            : `Wallet payment of ${rupees.format(brief.offerPrice)} released to ${brief.editorName}.`}
        </p>
      )}

      {status === 'upi_submitted' && (
        <div className="mt-3 grid gap-3 rounded-2xl border border-indigo-night/15 bg-cream p-4">
          <p>
            UPI reference / UTR: <span className="font-semibold tabular-nums">{brief.upiReference}</span>
          </p>
          {identity.role === 'editor' ? (
            <div>
              <button type="button" disabled={isBusy} onClick={() => void confirmUpi()} className={mainButton}>
                <Icon name="check" />
                {isBusy ? 'Confirming…' : 'Confirm payment received'}
              </button>
            </div>
          ) : (
            <p className={quiet}>Waiting for {brief.editorName} to confirm the UPI transfer.</p>
          )}
        </div>
      )}

      {status === 'unpaid' && identity.role === 'creator' && (
        <div className="mt-3 grid gap-3 rounded-2xl border border-indigo-night/15 bg-cream p-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={mode === 'wallet'}
              onClick={() => setMode('wallet')}
              className={`${plainButton} min-h-11 px-3 text-base aria-pressed:border-indigo-night aria-pressed:bg-indigo-soft`}
            >
              Pay from wallet
            </button>
            <button
              type="button"
              aria-pressed={mode === 'upi'}
              onClick={() => setMode('upi')}
              className={`${plainButton} min-h-11 px-3 text-base aria-pressed:border-indigo-night aria-pressed:bg-indigo-soft`}
            >
              Direct UPI (₹0 fee)
            </button>
          </div>

          {mode === 'wallet' ? (
            <div className="grid gap-3">
              <p className={quiet}>
                Pay {rupees.format(brief.offerPrice)} from your wallet balance. It stays held safely until you approve
                the final video.
              </p>
              <div>
                <button type="button" disabled={isBusy} onClick={() => void lockEscrow()} className={mainButton}>
                  <Icon name="check" />
                  {isBusy ? 'Paying…' : `Pay ${rupees.format(brief.offerPrice)} from wallet`}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(event) => void submitUpi(event)} className="grid gap-3">
              {brief.editorUpiId ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-night/15 bg-white p-3">
                  <div>
                    <p className={`text-sm ${quiet}`}>Editor UPI ID</p>
                    <p className="font-semibold">{brief.editorUpiId}</p>
                  </div>
                  <a
                    href={buildUpiUrl(brief.editorUpiId, brief.editorName, brief.offerPrice)}
                    className={`${mainButton} min-h-11 px-4 text-base`}
                  >
                    Open UPI app
                  </a>
                </div>
              ) : (
                <p className={quiet}>
                  {brief.editorName} has not added a UPI ID yet. Ask them in Messages below or pay from wallet.
                </p>
              )}
              <label className="block">
                <span className="text-base font-semibold">UPI Reference / UTR number</span>
                <input
                  name="upiReference"
                  required
                  autoComplete="off"
                  minLength={6}
                  maxLength={32}
                  placeholder="Enter 12-digit UTR after paying…"
                  value={utr}
                  onChange={(event) => setUtr(event.target.value)}
                  className={fieldBox}
                />
              </label>
              <div>
                <button type="submit" disabled={isBusy || utr.trim().length < 6} className={mainButton}>
                  {isBusy ? 'Submitting…' : 'Mark UPI paid'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {status === 'unpaid' && identity.role === 'editor' && (
        <p className={`mt-2 ${quiet}`}>Waiting for the creator to pay from wallet or send a Direct UPI payment.</p>
      )}

      {problem && (
        <Problem>
          <p>{problem}</p>
        </Problem>
      )}
    </section>
  );
}
