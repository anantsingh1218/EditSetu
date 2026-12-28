import { useState } from 'react';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { Brief } from '../../types.ts';
import { Details, rupees } from '../EditorDetails.tsx';
import { Problem, mainButton, plainButton } from '../job/parts.tsx';
import { BriefSections, StatusLabel } from './BriefSections.tsx';

// One request, as the chosen editor sees it.
export function EditorRequest({ identity, request }: { identity: Identity; request: Brief }) {
  const [brief, setBrief] = useState(request);
  const [showOriginal, setShowOriginal] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { translation } = brief;
  const isTranslated = translation !== null && !showOriginal;

  async function answer(status: 'accepted' | 'declined') {
    setIsSending(true);
    setProblem(null);
    try {
      setBrief(await sendApi<Brief>(`/api/my/requests/${brief.id}/answer`, identity, { status }));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <li className="rounded-3xl bg-indigo-raised p-5">
      <div role="status">
        <StatusLabel status={brief.status} />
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

      <div className="mt-3 border-t border-cream/15 pt-4">
        {brief.translationStatus === 'failed' && (
          <p className="mb-4 text-cream/80">A translation is not available. This is the original English brief.</p>
        )}
        {brief.translationStatus === 'pending' && (
          <p className="mb-4 text-cream/80">The translation is not ready yet. This is the original English brief.</p>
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
            <button type="button" disabled={isSending} onClick={() => void answer('accepted')} className={mainButton}>
              Accept
            </button>
            <button type="button" disabled={isSending} onClick={() => void answer('declined')} className={plainButton}>
              Decline
            </button>
          </div>
          <p className="mt-2 text-center text-cream/80">You can answer only once.</p>
        </div>
      )}
    </li>
  );
}
