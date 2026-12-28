import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_REVISIONS, MAX_SECTION, SECTIONS } from '../../brief.ts';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { Brief, BriefContent, BriefDraft, Editor, Job } from '../../types.ts';
import { rupees } from '../EditorDetails.tsx';
import { Problem, StepTitle, fieldBox, mainButton, plainButton } from '../job/parts.tsx';

interface Props {
  identity: Identity;
  job: Job;
  editor: Editor;
  alreadySent: boolean;
  onSent: () => void;
  onSeeRequests: () => void;
  onBack: () => void;
}

// Accepts "1,500" and "₹1500". Gives null for anything that is not a whole number.
function readNumber(text: string): number | null {
  const plain = text.replace(/[₹,\s]/g, '');
  return /^\d+$/.test(plain) ? Number(plain) : null;
}

export function HireFlow({ identity, job, editor, alreadySent, onSent, onSeeRequests, onBack }: Props) {
  const [wasSent] = useState(alreadySent);
  const [draft, setDraft] = useState<BriefDraft | null>(null);
  const [tries, setTries] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState<Brief | null>(null);

  useEffect(() => {
    if (wasSent) return;
    const controller = new AbortController();
    setProblem(null);
    sendApi<BriefDraft>(`/api/my/jobs/${job.id}/brief`, identity, { editorId: editor.id }, controller.signal)
      .then(setDraft)
      .catch((error: Error) => {
        if (!controller.signal.aborted) setProblem(error.message);
      });
    return () => controller.abort();
    // The draft is loaded once for this job and editor, and again only on "Try again".
  }, [job.id, editor.id, wasSent, tries]);

  const requestsButton = (
    <button type="button" onClick={onSeeRequests} className={mainButton}>
      See my requests
    </button>
  );

  return (
    <div className="mx-auto max-w-xl px-4 pt-4 pb-12">
      <button type="button" onClick={onBack} className="mb-4 min-h-12 pr-4 font-semibold underline underline-offset-4">
        ← Back to reels
      </button>

      {sent ? (
        <>
          <StepTitle>Sent to {editor.name}</StepTitle>
          <p className="mt-2 mb-6 text-cream/80">
            {sent.translationStatus === 'ready' &&
              `They will read it in ${sent.translation?.language}, and can also see your English brief.`}
            {sent.translationStatus === 'failed' &&
              `A translation into ${editor.languages[0]} is not available, so they will read your English brief.`}
            {sent.translationStatus === 'not needed' && 'They will read your English brief.'}
          </p>
          {requestsButton}
        </>
      ) : wasSent ? (
        <>
          <StepTitle>You have already sent this job to {editor.name}</StepTitle>
          <div className="mt-6">{requestsButton}</div>
        </>
      ) : draft ? (
        <BriefForm
          identity={identity}
          job={job}
          editor={editor}
          draft={draft}
          onSent={(brief) => {
            setSent(brief);
            onSent();
          }}
        />
      ) : problem ? (
        <>
          <StepTitle>Your brief did not load</StepTitle>
          <Problem>
            <p>{problem}</p>
            <button type="button" onClick={() => setTries(tries + 1)} className={`${plainButton} mt-3`}>
              Try again
            </button>
          </Problem>
        </>
      ) : (
        <>
          <StepTitle>Writing your brief…</StepTitle>
          <p className="mt-2 text-cream/80">You can change everything before it is sent.</p>
        </>
      )}
    </div>
  );
}

interface FormProps {
  identity: Identity;
  job: Job;
  editor: Editor;
  draft: BriefDraft;
  onSent: (brief: Brief) => void;
}

function BriefForm({ identity, job, editor, draft, onSent }: FormProps) {
  const [content, setContent] = useState<BriefContent>(
    () => Object.fromEntries(SECTIONS.map(([key]) => [key, draft.sections[key].text])) as BriefContent,
  );
  const [offer, setOffer] = useState('');
  const [revisions, setRevisions] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const isLocked = useRef(false); // changes at once, so a double tap cannot get through

  async function send(event: FormEvent) {
    event.preventDefault();
    if (isLocked.current) return;
    const offerPrice = readNumber(offer);
    const revisionCount = readNumber(revisions);
    if (offerPrice === null || offerPrice === 0) return setProblem('Enter your offer in whole rupees.');
    if (revisionCount === null || revisionCount > MAX_REVISIONS) {
      return setProblem(`Enter a number of revisions from 0 to ${MAX_REVISIONS}.`);
    }

    isLocked.current = true;
    setIsSending(true);
    setProblem(null);
    try {
      const body = { jobId: job.id, editorId: editor.id, content, offerPrice, revisions: revisionCount };
      onSent(await sendApi<Brief>('/api/my/requests', identity, body));
    } catch (error) {
      setProblem((error as Error).message);
      isLocked.current = false;
      setIsSending(false);
    }
  }

  return (
    <>
      <StepTitle>Your brief for {editor.name}</StepTitle>
      <p className="mt-2 text-cream/80">
        {draft.isPlain
          ? 'We could not add ideas right now, so this has only the details you gave. Fill in what you like.'
          : 'Check every part and change what you like. “Suggested” marks ideas that you did not say.'}
      </p>

      <form onSubmit={(event) => void send(event)} className="mt-6 grid gap-5">
        {SECTIONS.map(([key, title]) => {
          const section = draft.sections[key];
          const isSuggested = section.isSuggested && content[key] === section.text;
          return (
            <div key={key}>
              <div className="flex items-center gap-3">
                <label htmlFor={`brief-${key}`} className="font-semibold">
                  {title}
                </label>
                {isSuggested && (
                  <span id={`suggested-${key}`} className="rounded-full border border-marigold px-2.5 text-base">
                    Suggested
                  </span>
                )}
              </div>
              <textarea
                id={`brief-${key}`}
                aria-describedby={isSuggested ? `suggested-${key}` : undefined}
                rows={key === 'platformAndLength' || key === 'deadline' ? 1 : 3}
                required={key === 'goal'}
                maxLength={MAX_SECTION}
                value={content[key]}
                onChange={(event) => setContent({ ...content, [key]: event.target.value })}
                className={`${fieldBox} py-3 leading-snug`}
              />
            </div>
          );
        })}

        <div className="grid grid-cols-2 items-start gap-4 rounded-3xl bg-indigo-raised p-4">
          <label className="block">
            <span className="font-semibold">Your offer (₹)</span>
            <input
              required
              inputMode="numeric"
              autoComplete="off"
              value={offer}
              onChange={(event) => setOffer(event.target.value)}
              className={fieldBox}
            />
          </label>
          <div>
            <p className="font-semibold">Starting rate</p>
            <p className="mt-1 flex min-h-13 items-center font-display text-2xl font-bold">
              {rupees.format(editor.startingRate)}
            </p>
          </div>
          <label className="col-span-2 block">
            <span className="font-semibold">Number of revisions</span>
            <input
              required
              inputMode="numeric"
              autoComplete="off"
              value={revisions}
              onChange={(event) => setRevisions(event.target.value)}
              className={fieldBox}
            />
          </label>
        </div>

        {problem && (
          <Problem>
            <p>{problem}</p>
          </Problem>
        )}
        <div>
          <button type="submit" disabled={isSending} className={`${mainButton} w-full`}>
            {isSending ? 'Sending…' : 'Approve and send'}
          </button>
          <p className="mt-2 text-center text-cream/80">Nothing is sent before you tap this.</p>
        </div>
      </form>
    </>
  );
}
