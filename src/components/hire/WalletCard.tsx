import { useState } from 'react';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { WalletSummary } from '../../types.ts';
import { useApi } from '../../useApi.ts';
import { rupees } from '../EditorDetails.tsx';
import { Problem, card, linkButton, plainButton, quiet } from '../parts.tsx';

interface Props {
  identity: Identity;
  refreshKey?: number;
}

// Compact in-app wallet summary for demo/pilot credits and held payments.
export function WalletCard({ identity, refreshKey = 0 }: Props) {
  const [localKey, setLocalKey] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const wallet = useApi<WalletSummary>('/api/my/wallet', identity, refreshKey + localKey);

  async function addDemoCredits() {
    setIsAdding(true);
    setProblem(null);
    try {
      await sendApi<WalletSummary>('/api/my/wallet/topup', identity, { amount: 5000 });
      setLocalKey((n) => n + 1);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsAdding(false);
    }
  }

  if (wallet.status !== 'ready') return null;
  const { balance, transactions } = wallet.data;

  return (
    <section aria-label="Wallet" className={`${card} mb-6`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className={`text-base ${quiet}`}>Wallet balance</p>
          <p className="font-display text-3xl font-bold tabular-nums">{rupees.format(balance)}</p>
        </div>
        {identity.role === 'creator' && (
          <button
            type="button"
            disabled={isAdding}
            onClick={() => void addDemoCredits()}
            className={`${plainButton} px-4 text-base`}
          >
            {isAdding ? 'Adding…' : '+ Add ₹5,000 demo credits'}
          </button>
        )}
      </div>

      {problem && (
        <Problem>
          <p>{problem}</p>
        </Problem>
      )}

      {transactions.length > 0 && (
        <details className="mt-3">
          <summary className={`${linkButton} cursor-pointer text-base`}>
            Recent wallet activity ({transactions.length})
          </summary>
          <ul className="mt-2 divide-y divide-indigo-night/15">
            {transactions.slice(0, 8).map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-4 py-2 text-base">
                <span className="min-w-0 break-words">{tx.note}</span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {tx.amount >= 0 ? `+${rupees.format(tx.amount)}` : `-${rupees.format(Math.abs(tx.amount))}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
