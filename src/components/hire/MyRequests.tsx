import type { Brief } from '../../types.ts';
import type { ApiState } from '../../useApi.ts';
import { rupees } from '../EditorDetails.tsx';
import { StepTitle, plainButton } from '../job/parts.tsx';
import { Message } from '../Message.tsx';
import { BriefSections, StatusLabel } from './BriefSections.tsx';

interface Props {
  requests: ApiState<Brief[]>;
  onRefresh: () => void;
  onBack: () => void;
}

// The creator's own requests, newest first.
export function MyRequests({ requests, onRefresh, onBack }: Props) {
  return (
    <div className="mx-auto max-w-xl px-4 pt-4 pb-12">
      <button type="button" onClick={onBack} className="mb-4 min-h-12 pr-4 font-semibold underline underline-offset-4">
        ← Back to reels
      </button>
      <StepTitle>My requests</StepTitle>

      <div className="mt-6">
        {requests.status === 'loading' && <Message title="Loading your requests…" />}
        {requests.status === 'error' && <Message title="Your requests did not load" text={requests.message} />}
        {requests.status === 'ready' && requests.data.length === 0 && (
          <Message title="No requests yet" text="Tap “Hire this editor” on a reel to send one." />
        )}
        {requests.status === 'ready' && requests.data.length > 0 && (
          <>
            <ul className="grid gap-4">
              {[...requests.data].reverse().map((brief) => (
                <li key={brief.id} className="rounded-3xl bg-indigo-raised p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-2xl">{brief.editorName}</h2>
                    <StatusLabel status={brief.status} />
                  </div>
                  <p className="mt-2">
                    {rupees.format(brief.offerPrice)} · {brief.revisions}{' '}
                    {brief.revisions === 1 ? 'revision' : 'revisions'}
                  </p>
                  <details className="mt-1">
                    <summary className="flex min-h-12 cursor-pointer items-center font-semibold underline underline-offset-4">
                      See the brief
                    </summary>
                    {brief.translationStatus === 'failed' && (
                      <p className="mb-3 text-cream/80">Sent in English. A translation is not available.</p>
                    )}
                    <BriefSections content={brief.content} />
                  </details>
                </li>
              ))}
            </ul>
            <button type="button" onClick={onRefresh} className={`${plainButton} mt-6`}>
              Check for answers
            </button>
          </>
        )}
      </div>
    </div>
  );
}
