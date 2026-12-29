import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_REVISIONS, MAX_SECTION, SECTIONS } from '../../brief.ts';
import type { Identity } from '../../identity.ts';
import { sendApi } from '../../sendApi.ts';
import type { Brief, BriefContent, BriefDraft, Editor, Job, PaymentMethod, PitchDraft } from '../../types.ts';
import { rupees } from '../EditorDetails.tsx';
import { Icon } from '../Icon.tsx';
import { BackButton, Problem, card, StepTitle, fieldBox, mainButton, plainButton, quiet } from '../parts.tsx';

interface Props {
  identity: Identity;
  job: Job;
  editor: Editor;
  alreadySent: boolean;
  savedDraft?: PitchDraft;
  onDraftSaved?: () => void;
  onSent: () => void;
  onSeeRequests: () => void;
  onBack: () => void;
}

// Accepts "1,500" and "₹1500". Gives null for anything that is not a whole number.
function readNumber(text: string): number | null {
  const plain = text.replace(/[₹,\s]/g, '');
  return /^\d+$/.test(plain) ? Number(plain) : null;
}

export function HireFlow({
  identity,
  job,
  editor,
  alreadySent,
  savedDraft,
  onDraftSaved,
  onSent,
  onSeeRequests,
  onBack,
}: Props) {
  const [wasSent] = useState(alreadySent);
  const [draft, setDraft] = useState<BriefDraft | null>(null);
  const [tries, setTries] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState<Brief | null>(null);

  const { role, id: userId } = identity;

  useEffect(() => {
    if (wasSent) return;
    const controller = new AbortController();
    setProblem(null);
    sendApi<BriefDraft>(`/api/my/jobs/${job.id}/brief`, { role, id: userId }, { editorId: editor.id }, controller.signal)
      .then(setDraft)
      .catch((error: Error) => {
        if (!controller.signal.aborted) setProblem(error.message);
      });
    return () => controller.abort();
    // The draft is loaded once for this job and editor, and again only on "Try again".
  }, [job.id, editor.id, role, userId, wasSent, tries]);

  const requestsButton = (
    <button type="button" onClick={onSeeRequests} className={mainButton}>
      <Icon name="requests" />
      See postings
    </button>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pt-3 pb-12 sm:px-8 lg:pt-8">
      <BackButton onClick={onBack}>Back to edits</BackButton>

      {sent ? (
        <>
          <StepTitle>Sent to {editor.name}</StepTitle>
          <p className={`mt-2 mb-6 ${quiet}`}>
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
          savedDraft={savedDraft}
          onDraftSaved={onDraftSaved}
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
          <p className={`mt-2 ${quiet}`}>You can change everything before it is sent.</p>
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
  savedDraft?: PitchDraft;
  onDraftSaved?: () => void;
  onSent: (brief: Brief) => void;
}

function BriefForm({ identity, job, editor, draft, savedDraft, onDraftSaved, onSent }: FormProps) {
  const [content, setContent] = useState<BriefContent>(
    () =>
      savedDraft?.content ??
      (Object.fromEntries(SECTIONS.map(([key]) => [key, draft.sections[key].text])) as BriefContent),
  );
  const [offer, setOffer] = useState(savedDraft?.offerPrice ?? '');
  const [revisions, setRevisions] = useState(savedDraft?.revisions ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(savedDraft?.paymentMethod ?? 'wallet');
  const [problem, setProblem] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [invalidField, setInvalidField] = useState<'offer' | 'revisions' | null>(null);
  const [isSending, setIsSending] = useState(false);
  const isLocked = useRef(false); // changes at once, so a double tap cannot get through
  const offerRef = useRef<HTMLInputElement>(null);
  const revisionsRef = useRef<HTMLInputElement>(null);

  const hasChanges =
    offer !== (savedDraft?.offerPrice ?? '') ||
    revisions !== (savedDraft?.revisions ?? '') ||
    SECTIONS.some(([key]) => content[key] !== (savedDraft?.content[key] ?? draft.sections[key].text));

  // Warn before closing or reloading when the creator has unsaved brief edits.
  useEffect(() => {
    if (!hasChanges || isSending) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasChanges, isSending]);

  async function saveAsDraft() {
    setIsSavingDraft(true);
    setProblem(null);
    setDraftNote(null);
    try {
      await sendApi<PitchDraft>('/api/my/drafts', identity, {
        jobId: job.id,
        editorId: editor.id,
        content,
        offerPrice: offer,
        revisions,
        paymentMethod,
      });
      setDraftNote('Pitch saved to drafts. You can finish and send it later from Requests.');
      onDraftSaved?.();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsSavingDraft(false);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (isLocked.current) return;
    const offerPrice = readNumber(offer);
    const revisionCount = readNumber(revisions);
    if (offerPrice === null || offerPrice === 0) {
      setInvalidField('offer');
      setProblem('Enter your offer in whole rupees.');
      offerRef.current?.focus();
      return;
    }
    if (revisionCount === null || revisionCount > MAX_REVISIONS) {
      setInvalidField('revisions');
      setProblem(`Enter a number of revisions from 0 to ${MAX_REVISIONS}.`);
      revisionsRef.current?.focus();
      return;
    }

    isLocked.current = true;
    setIsSending(true);
    setInvalidField(null);
    setProblem(null);
    try {
      const body = {
        jobId: job.id,
        editorId: editor.id,
        content,
        offerPrice,
        revisions: revisionCount,
        paymentMethod,
      };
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
      <p className={`mt-2 ${quiet}`}>
        {draft.isPlain
          ? 'We could not add ideas right now, so this has only the details you gave. Fill in what you like.'
          : 'Check every part and change what you like. “Suggested” marks ideas that you did not say.'}
      </p>

      <form
        onSubmit={(event) => void send(event)}
        className="mt-6 grid gap-5 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-8"
      >
        <div className={`${card} grid gap-5`}>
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
                  name={key}
                  autoComplete="off"
                  aria-describedby={isSuggested ? `suggested-${key}` : undefined}
                  rows={key === 'deadline' ? 1 : key === 'platformAndLength' ? 2 : 3}
                  required={key === 'goal'}
                  maxLength={MAX_SECTION}
                  value={content[key]}
                  onChange={(event) => setContent({ ...content, [key]: event.target.value })}
                  className={`${fieldBox} py-3 leading-snug`}
                />
              </div>
            );
          })}
        </div>

        {/* On a laptop the offer stays in view beside the brief. */}
        <div className="lg:sticky lg:top-5">
          <div className={`${card} grid grid-cols-2 items-start gap-4`}>
            <label className="block">
              <span className="font-semibold">Your offer (₹)</span>
              <input
                ref={offerRef}
                name="offerPrice"
                required
                inputMode="numeric"
                autoComplete="off"
                aria-invalid={invalidField === 'offer' || undefined}
                value={offer}
                onChange={(event) => {
                  setOffer(event.target.value);
                  if (invalidField === 'offer') setInvalidField(null);
                }}
                className={fieldBox}
              />
            </label>
            <div>
              <p className="font-semibold">Starting rate</p>
              <p className="mt-1 flex min-h-13 items-center font-display text-2xl font-bold tabular-nums">
                {rupees.format(editor.startingRate)}
              </p>
            </div>
            <label className="col-span-2 block">
              <span className="font-semibold">Number of revisions</span>
              <input
                ref={revisionsRef}
                name="revisions"
                required
                inputMode="numeric"
                autoComplete="off"
                aria-invalid={invalidField === 'revisions' || undefined}
                value={revisions}
                onChange={(event) => {
                  setRevisions(event.target.value);
                  if (invalidField === 'revisions') setInvalidField(null);
                }}
                className={fieldBox}
              />
            </label>
            <fieldset className="col-span-2">
              <legend className="font-semibold">Payment option</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'wallet'}
                  onClick={() => setPaymentMethod('wallet')}
                  className={`${plainButton} min-h-11 px-2 text-base aria-pressed:border-indigo-night aria-pressed:bg-indigo-soft`}
                >
                  Wallet
                </button>
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'upi'}
                  onClick={() => setPaymentMethod('upi')}
                  className={`${plainButton} min-h-11 px-2 text-base aria-pressed:border-indigo-night aria-pressed:bg-indigo-soft`}
                >
                  Direct UPI
                </button>
              </div>
            </fieldset>
          </div>

          {draftNote && (
            <p role="status" className="mt-4 rounded-2xl border border-indigo-night/15 bg-indigo-soft px-4 py-3 text-base font-semibold">
              {draftNote}
            </p>
          )}
          {problem && (
            <Problem>
              <p>{problem}</p>
            </Problem>
          )}
          <div className="mt-5 grid gap-3">
            <button type="submit" disabled={isSending} className={`${mainButton} w-full`}>
              <Icon name="send" />
              {isSending ? 'Sending…' : 'Approve and send'}
            </button>
            <button
              type="button"
              disabled={isSending || isSavingDraft}
              onClick={() => void saveAsDraft()}
              className={`${plainButton} w-full`}
            >
              {isSavingDraft ? 'Saving draft…' : 'Save as draft'}
            </button>
            <p className={`text-center ${quiet}`}>Nothing is sent before you tap “Approve and send”.</p>
          </div>
        </div>
      </form>
    </>
  );
}
