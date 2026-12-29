import { useState } from 'react';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { Brief } from '../../types.ts';
import { Details, rupees } from '../EditorDetails.tsx';
import { Icon } from '../Icon.tsx';
import { BackButton, Problem, card, mainButton, plainButton, quiet } from '../parts.tsx';
import { BriefSections, StatusLabel } from './BriefSections.tsx';
import { OrderStepper } from './OrderStepper.tsx';
import { RequestChat } from './RequestChat.tsx';
import { RequestDeliveries } from './RequestDeliveries.tsx';
import { RequestPayment } from './RequestPayment.tsx';

type DetailTab = 'overview' | 'deliveries' | 'messages';

// Dedicated detail view for one request, as the chosen editor sees it.
export function EditorRequest({
  identity,
  request,
  onBack,
  onUpdated,
}: {
  identity: Identity;
  request: Brief;
  onBack: () => void;
  onUpdated?: (brief: Brief) => void;
}) {
  const [brief, setBrief] = useState(request);
  const [tab, setTab] = useState<DetailTab>('overview');
  const [showOriginal, setShowOriginal] = useState(false);
  const [pending, setPending] = useState<'accepted' | 'declined' | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { translation } = brief;
  const isTranslated = translation !== null && !showOriginal;
  const isSending = pending !== null;

  function applyUpdate(next: Brief) {
    setBrief(next);
    onUpdated?.(next);
  }

  async function retryTranslation() {
    setIsTranslating(true);
    setProblem(null);
    try {
      const updated = await sendApi<Brief>(`/api/my/requests/${brief.id}/translate`, identity, {});
      applyUpdate(updated);
      if (updated.translationStatus === 'ready') setShowOriginal(false);
      else setProblem('Translation is still not available right now. Please try again later.');
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsTranslating(false);
    }
  }

  async function answer(status: 'accepted' | 'declined') {
    setPending(status);
    setProblem(null);
    try {
      applyUpdate(await sendApi<Brief>(`/api/my/requests/${brief.id}/answer`, identity, { status }));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setPending(null);
    }
  }

  return (
    <div>
      <BackButton onClick={onBack}>Back to requests</BackButton>

      <div className={`${card} mt-2`}>
        <div role="status" className="flex flex-wrap items-center justify-between gap-2">
          <StatusLabel status={brief.status} />
          <span className="font-display text-2xl font-bold tabular-nums">{rupees.format(brief.offerPrice)}</span>
        </div>

        <div className="mt-2">
          <Details
            rows={[
              ['Offer', rupees.format(brief.offerPrice)],
              ['Revisions', String(brief.revisions)],
              ['Deadline', brief.content.deadline || 'Not decided yet'],
            ]}
          />
        </div>

        <OrderStepper brief={brief} identity={identity} onUpdated={applyUpdate} />

        {brief.status === 'accepted' && (
          <div role="tablist" aria-label="Request sections" className="mt-5 grid grid-cols-3 gap-2">
            {(
              [
                ['overview', 'Brief & Pay'],
                ['deliveries', 'Deliveries'],
                ['messages', 'Messages'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`${plainButton} min-h-11 px-2 text-base aria-selected:border-indigo-night aria-selected:bg-indigo-soft`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {(brief.status !== 'accepted' || tab === 'overview') && (
          <>
            {brief.status === 'accepted' && (
              <RequestPayment brief={brief} identity={identity} onUpdated={applyUpdate} />
            )}

            <div className="mt-4 border-t border-indigo-night/15 pt-4">
              {brief.translationStatus === 'failed' && (
                <div className="mb-4">
                  <p className={quiet}>A translation is not available. This is the original English brief.</p>
                  <button
                    type="button"
                    disabled={isTranslating}
                    onClick={() => void retryTranslation()}
                    className={`${plainButton} mt-3`}
                  >
                    <Icon name="refresh" />
                    {isTranslating ? 'Translating…' : 'Try translating again'}
                  </button>
                </div>
              )}
              {brief.translationStatus === 'pending' && (
                <p className={`mb-4 ${quiet}`}>The translation is not ready yet. This is the original English brief.</p>
              )}
              <BriefSections
                content={isTranslated ? translation.content : brief.content}
                headings={isTranslated ? translation.headings : undefined}
              />
              {translation && (
                <button type="button" onClick={() => setShowOriginal(!showOriginal)} className={`${plainButton} mt-5`}>
                  {showOriginal ? `See in ${translation.language}` : 'See original'}
                </button>
              )}
            </div>

            {problem && (
              <Problem>
                <p>{problem}</p>
              </Problem>
            )}
            {brief.status === 'sent' && (
              <div className="mt-6">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => void answer('accepted')}
                    className={`${mainButton} px-3`}
                  >
                    <Icon name="check" />
                    {pending === 'accepted' ? 'Accepting…' : 'Accept'}
                  </button>
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => void answer('declined')}
                    className={`${plainButton} px-3`}
                  >
                    <Icon name="close" />
                    {pending === 'declined' ? 'Declining…' : 'Decline'}
                  </button>
                </div>
                <p className={`mt-2 text-center ${quiet}`}>You can answer only once.</p>
              </div>
            )}
          </>
        )}

        {brief.status === 'accepted' && tab === 'deliveries' && (
          <RequestDeliveries
            briefId={brief.id}
            maxRevisions={brief.revisions}
            paymentStatus={brief.paymentStatus}
            identity={identity}
          />
        )}

        {brief.status === 'accepted' && tab === 'messages' && (
          <RequestChat briefId={brief.id} identity={identity} otherLabel="Creator" />
        )}
      </div>
    </div>
  );
}
