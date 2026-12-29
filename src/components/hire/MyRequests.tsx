import { motion } from 'framer-motion';
import { useEffect, useState, type FormEvent } from 'react';
import { useReducedMotion } from '@/useReducedMotion';
import { MAX_OFFER } from '../../brief.ts';
import { formatDate, todayInIndia } from '../../dates.ts';
import type { Identity } from '../../identity.ts';
import { ALL_LANGUAGES } from '../../languages.ts';
import { sendApi } from '../../sendApi.ts';
import type { Brief, Job, JobPitch, PitchDraft } from '../../types.ts';
import { useApi, type ApiState } from '../../useApi.ts';
import { rupees } from '../EditorDetails.tsx';
import { Icon } from '../Icon.tsx';
import { Message } from '../Message.tsx';
import { BackButton, Problem, card, fieldBox, mainButton, pageTitle, plainButton, quiet } from '../parts.tsx';
import { FilterChip } from '../ui/FilterPopover.tsx';
import { SelectField } from '../ui/SelectField.tsx';
import { BriefSections, StatusLabel } from './BriefSections.tsx';
import { OrderStepper } from './OrderStepper.tsx';
import { RequestChat } from './RequestChat.tsx';
import { RequestDeliveries } from './RequestDeliveries.tsx';
import { RequestPayment } from './RequestPayment.tsx';

type DetailTab = 'overview' | 'deliveries' | 'messages';
type PostingsSection = 'postings' | 'requests';

const PLATFORM_OPTIONS: [string, string][] = [
  ['Instagram Reels', 'Instagram Reels'],
  ['YouTube Shorts', 'YouTube Shorts'],
  ['YouTube', 'YouTube'],
  ['LinkedIn', 'LinkedIn'],
  ['Podcast / Other', 'Podcast / Other'],
];

const LENGTH_OPTIONS: [string, string][] = [
  ['Up to 30 seconds', '30 seconds'],
  ['30–60 seconds', '60 seconds'],
  ['1–5 minutes', '1–5 min'],
  ['5–15 minutes', '5–15 min'],
  ['15+ minutes', '15+ min'],
];

interface Props {
  identity: Identity;
  requests: ApiState<Brief[]>;
  drafts: PitchDraft[];
  pitches: JobPitch[];
  selectedId?: string;
  initialSection?: PostingsSection;
  onSelectRequest: (briefId: string) => void;
  onBackToList: () => void;
  onResumeDraft: (draft: PitchDraft) => void;
  onDiscardDraft: (draft: PitchDraft) => void;
  onHirePitch: (pitch: JobPitch) => void;
  onDeclinePitch: (pitch: JobPitch) => void;
  onRefresh: () => void;
}

// Creator's job postings, incoming editor applications, and active hired briefs.
export function MyRequests({
  identity,
  requests,
  drafts,
  pitches,
  selectedId,
  initialSection = 'postings',
  onSelectRequest,
  onBackToList,
  onResumeDraft,
  onDiscardDraft,
  onHirePitch,
  onDeclinePitch,
  onRefresh,
}: Props) {
  const reducedMotion = useReducedMotion();
  const [section, setSection] = useState<PostingsSection>(initialSection);
  const [tab, setTab] = useState<DetailTab>('overview');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);
  const [jobsRefreshKey, setJobsRefreshKey] = useState(0);
  const [showPostModal, setShowPostModal] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [closingJobId, setClosingJobId] = useState<string | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);

  const jobs = useApi<Job[]>('/api/my/jobs', identity, jobsRefreshKey);
  const allJobs = jobs.status === 'ready' ? jobs.data : [];
  const openJobs = allJobs.filter((job) => job.isOpen && job.status !== 'closed');
  const pendingPitches = pitches.filter((pitch) => pitch.status === 'pending');

  const selected =
    selectedId && requests.status === 'ready' ? requests.data.find((item) => item.id === selectedId) : undefined;

  async function closeJob(jobId: string) {
    setClosingJobId(jobId);
    setJobError(null);
    setStatusNote(null);
    try {
      await sendApi<Job>(`/api/my/jobs/${encodeURIComponent(jobId)}/close`, identity, {});
      setStatusNote('Job posting closed. Editors will no longer see it on the Jobs board.');
      setJobsRefreshKey((n) => n + 1);
      onRefresh();
    } catch (error) {
      setJobError((error as Error).message);
    } finally {
      setClosingJobId(null);
    }
  }

  function refreshAll() {
    setJobsRefreshKey((n) => n + 1);
    onRefresh();
  }

  if (selected) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-5 pb-12 sm:px-8 lg:pt-8">
        <BackButton onClick={onBackToList}>Back to postings</BackButton>

        <div className={`${card} mt-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-3xl font-bold">{selected.editorName}</h1>
            <StatusLabel status={selected.status} />
          </div>
          <p className={`mt-1 tabular-nums ${quiet}`}>
            {rupees.format(selected.offerPrice)} · {selected.revisions}{' '}
            {selected.revisions === 1 ? 'revision' : 'revisions'}
            {selected.content.deadline ? ` · Due ${selected.content.deadline}` : ''}
          </p>

          <OrderStepper brief={selected} identity={identity} onUpdated={onRefresh} />

          {selected.status === 'accepted' && (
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

          {(selected.status !== 'accepted' || tab === 'overview') && (
            <>
              {selected.status === 'accepted' && (
                <RequestPayment brief={selected} identity={identity} onUpdated={() => onRefresh()} />
              )}
              <div className="mt-5 border-t border-indigo-night/15 pt-4">
                <h2 className="mb-3 font-display text-xl font-bold">Brief</h2>
                {selected.translationStatus === 'failed' && (
                  <p className={`mb-3 ${quiet}`}>Sent in English. A translation is not available.</p>
                )}
                <BriefSections content={selected.content} />
              </div>
            </>
          )}

          {selected.status === 'accepted' && tab === 'deliveries' && (
            <RequestDeliveries
              briefId={selected.id}
              maxRevisions={selected.revisions}
              paymentStatus={selected.paymentStatus}
              identity={identity}
              onApproved={onRefresh}
            />
          )}

          {selected.status === 'accepted' && tab === 'messages' && (
            <RequestChat briefId={selected.id} identity={identity} otherLabel={selected.editorName} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-12 sm:px-8 lg:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={pageTitle}>Postings</h1>
        {section === 'postings' && (
          <button
            type="button"
            onClick={() => {
              setStatusNote(null);
              setShowPostModal(true);
            }}
            className={`${mainButton} min-h-11 px-5 text-base`}
          >
            + Post a job
          </button>
        )}
      </div>

      {/* Animated segmented switcher: Job postings | Requests */}
      <div
        role="tablist"
        aria-label="Postings sections"
        className="mt-5 inline-flex rounded-2xl border border-indigo-night/20 bg-white p-1"
      >
        {(
          [
            ['postings', 'Job postings', openJobs.length],
            ['requests', 'Requests', pendingPitches.length],
          ] as const
        ).map(([key, label, count]) => {
          const isSelected = section === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSection(key)}
              className="relative inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-base font-semibold text-indigo-night transition-colors"
            >
              {isSelected && (
                <motion.span
                  layoutId="postings-section-pill"
                  transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-indigo-soft"
                />
              )}
              <span className="relative z-10">{label}</span>
              {count > 0 && (
                <span
                  className={`relative z-10 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs leading-5 font-bold tabular-nums ${
                    key === 'requests' ? 'bg-marigold text-indigo-night' : 'bg-indigo-night/10 text-indigo-night'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {statusNote && (
        <p
          role="status"
          className="mt-5 rounded-2xl border border-indigo-night/15 bg-indigo-soft px-4 py-3 font-semibold"
        >
          {statusNote}
        </p>
      )}

      {jobError && (
        <div className="mt-4">
          <Problem>
            <p>{jobError}</p>
          </Problem>
        </div>
      )}

      <div className="mt-6 grid gap-8">
        {section === 'postings' && (
          <section aria-label="Open job postings">
            {jobs.status === 'loading' && <Message title="Loading job postings…" />}
            {jobs.status === 'error' && <Message title="Job postings did not load" text={jobs.message} />}
            {jobs.status === 'ready' && openJobs.length === 0 && <Message title="No open job postings" />}
            {jobs.status === 'ready' && openJobs.length > 0 && (
              <ul className="grid gap-3">
                {[...openJobs].reverse().map((job) => {
                  const appCount = pendingPitches.filter((pitch) => pitch.jobId === job.id).length;
                  const tags = [job.platform, job.length, ...(job.languages ?? [])].filter(Boolean) as string[];
                  return (
                    <li key={job.id} className={`${card} grid gap-3`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="font-display text-2xl font-bold first-letter:uppercase">
                            {job.niche || 'Video editing job'}
                          </h2>
                          {job.deadline && (
                            <p className={`text-sm ${quiet}`}>Needed by {formatDate(job.deadline)}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {job.budget && (
                            <span className="rounded-full bg-indigo-soft px-3 py-0.5 text-base font-semibold tabular-nums">
                              Budget {rupees.format(job.budget)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setSection('requests')}
                            className="rounded-full bg-marigold/40 px-3 py-0.5 text-sm font-semibold transition-colors hover:bg-marigold/70"
                          >
                            {appCount} {appCount === 1 ? 'request' : 'requests'}
                          </button>
                        </div>
                      </div>

                      <p className="break-words whitespace-pre-line">{job.transcript}</p>

                      {tags.length > 0 && (
                        <ul className="flex flex-wrap gap-1.5">
                          {tags.map((tag) => (
                            <li
                              key={tag}
                              className="rounded-full border border-indigo-night/20 bg-cream px-2.5 py-0.5 text-sm first-letter:uppercase"
                            >
                              {tag}
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className={`text-sm ${quiet}`}>Live on the Editor Jobs board</span>
                        <button
                          type="button"
                          disabled={closingJobId === job.id}
                          onClick={() => void closeJob(job.id)}
                          className={`${plainButton} min-h-10 px-3.5 text-sm`}
                        >
                          {closingJobId === job.id ? 'Closing…' : 'Close job'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {section === 'requests' && (
          <>
            <section aria-label="Incoming editor requests">
              <h2 className="mb-3 text-2xl">Editor requests</h2>
              {pendingPitches.length === 0 ? (
                <Message title="No pending editor requests" />
              ) : (
                <ul className="grid gap-4">
                  {pendingPitches.map((pitch) => {
                    const matchingJob = allJobs.find((item) => item.id === pitch.jobId);
                    return (
                      <li key={pitch.id} className={`${card} grid gap-3`}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display text-2xl font-bold">{pitch.editorName}</h3>
                            {matchingJob && (
                              <p className={`text-sm ${quiet}`}>
                                Applied for: {matchingJob.niche || 'Video editing job'}
                              </p>
                            )}
                          </div>
                          <span className="rounded-full bg-indigo-soft px-3 py-0.5 text-base font-semibold tabular-nums">
                            {rupees.format(pitch.proposedPrice)} · {pitch.turnaroundDays}d
                          </span>
                        </div>
                        <p className="break-words whitespace-pre-line">{pitch.note}</p>
                        {pitch.sampleVideoUrl && (
                          <div>
                            {pitch.sampleTitle && (
                              <p className={`mb-1.5 text-base font-semibold ${quiet}`}>Sample: {pitch.sampleTitle}</p>
                            )}
                            <video
                              src={pitch.sampleVideoUrl}
                              aria-label={pitch.sampleTitle ?? `Sample by ${pitch.editorName}`}
                              controls
                              playsInline
                              preload="metadata"
                              className="aspect-[9/16] w-full max-w-52 rounded-2xl bg-indigo-night"
                            />
                          </div>
                        )}
                        <div className="flex flex-wrap gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => onHirePitch(pitch)}
                            className={`${mainButton} min-h-11 px-5 text-base`}
                          >
                            <Icon name="check" className="size-5" />
                            Accept &amp; hire
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeclinePitch(pitch)}
                            className={`${plainButton} min-h-11 px-4 text-base`}
                          >
                            Decline
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {drafts.length > 0 && (
              <section aria-label="Saved pitch drafts">
                <h2 className="mb-3 text-2xl">Saved drafts</h2>
                <ul className="grid gap-3">
                  {drafts.map((draft) => (
                    <li key={draft.id} className={card}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-2xl font-bold">{draft.editorName}</h3>
                        <span className="inline-block rounded-full border border-indigo-night/50 px-3 py-0.5 text-base font-semibold">
                          Draft
                        </span>
                      </div>
                      {draft.content.goal && <p className={`mt-1 line-clamp-2 ${quiet}`}>{draft.content.goal}</p>}
                      <div className="mt-4 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => onResumeDraft(draft)}
                          className={`${mainButton} px-4 text-base`}
                        >
                          Continue editing
                        </button>
                        <button
                          type="button"
                          onClick={() => onDiscardDraft(draft)}
                          className={`${plainButton} px-4 text-base`}
                        >
                          Discard
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-label="Active briefs">
              <h2 className="mb-3 text-2xl">Active briefs</h2>
              {requests.status === 'loading' && <Message title="Loading briefs…" />}
              {requests.status === 'error' && <Message title="Briefs did not load" text={requests.message} />}
              {requests.status === 'ready' && requests.data.length === 0 && <Message title="No active briefs yet" />}
              {requests.status === 'ready' && requests.data.length > 0 && (
                <ul className="grid gap-3">
                  {[...requests.data].reverse().map((brief) => (
                    <li key={brief.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setTab('overview');
                          onSelectRequest(brief.id);
                        }}
                        className={`${card} flex w-full flex-col gap-2 text-left transition-colors hover:border-indigo-night/40 hover:bg-indigo-soft/20`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-display text-2xl font-bold">{brief.editorName}</span>
                          <StatusLabel status={brief.status} />
                        </div>
                        {brief.content.goal && <p className={`line-clamp-1 ${quiet}`}>{brief.content.goal}</p>}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-base">
                          <span className="font-semibold tabular-nums">
                            {rupees.format(brief.offerPrice)} · {brief.revisions}{' '}
                            {brief.revisions === 1 ? 'revision' : 'revisions'}
                          </span>
                          <span className="font-semibold underline underline-offset-4">
                            {brief.status === 'accepted' ? 'Open brief, deliveries & chat →' : 'Open request →'}
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      {showPostModal && (
        <PostJobModal
          identity={identity}
          onClose={() => setShowPostModal(false)}
          onPosted={() => {
            setShowPostModal(false);
            setStatusNote('Job posted! Editors can now apply from the Jobs board.');
            refreshAll();
          }}
        />
      )}
    </div>
  );
}

// Modal form for publishing a new open job posting directly to the Editor Jobs board.
function PostJobModal({
  identity,
  onClose,
  onPosted,
}: {
  identity: Identity;
  onClose: () => void;
  onPosted: () => void;
}) {
  const [niche, setNiche] = useState('');
  const [description, setDescription] = useState('');
  const [platform, setPlatform] = useState('Instagram Reels');
  const [length, setLength] = useState('60 seconds');
  const [languages, setLanguages] = useState<string[]>([]);
  const [budget, setBudget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const availableLanguages = ALL_LANGUAGES.filter(
    (lang) => !languages.some((chosen) => chosen.toLowerCase() === lang.toLowerCase()),
  );

  // Close on Escape when not submitting.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isPosting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPosting, onClose]);

  function addLanguage(lang: string) {
    if (!lang) return;
    if (languages.length >= 10) return setProblem('You can select up to 10 languages.');
    if (!languages.some((item) => item.toLowerCase() === lang.toLowerCase())) {
      setLanguages((prev) => [...prev, lang]);
      setProblem(null);
    }
  }

  function removeLanguage(lang: string) {
    setLanguages((prev) => prev.filter((item) => item !== lang));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmedNiche = niche.trim();
    const trimmedDesc = description.trim();
    if (!trimmedNiche) return setProblem('Enter a topic or niche for your video.');
    if (!trimmedDesc) return setProblem('Describe what you need edited.');

    const cleanedBudget = budget.replace(/[₹,\s]/g, '');
    let parsedBudget: number | null = null;
    if (cleanedBudget) {
      const amount = Number(cleanedBudget);
      if (!Number.isInteger(amount) || amount < 1 || amount > MAX_OFFER) {
        return setProblem('Enter your budget in whole rupees.');
      }
      parsedBudget = amount;
    }

    setIsPosting(true);
    setProblem(null);
    try {
      await sendApi<Job>('/api/my/jobs', identity, {
        transcript: trimmedDesc,
        language: null,
        niche: trimmedNiche,
        styles: null,
        pacing: null,
        length: length || null,
        platform: platform || null,
        deadline: deadline || null,
        languages: languages.length > 0 ? languages : null,
        isOpen: true,
        budget: parsedBudget,
      });
      onPosted();
    } catch (error) {
      setProblem((error as Error).message);
      setIsPosting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-job-dialog-title"
      className="fixed inset-0 z-50 grid place-items-center p-4"
    >
      <button
        type="button"
        aria-label="Close post job dialog"
        tabIndex={-1}
        disabled={isPosting}
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-indigo-night/50 backdrop-blur-xs"
      />
      <form
        onSubmit={(event) => void submit(event)}
        className={`${card} relative z-10 grid max-h-[90dvh] w-full max-w-xl gap-4 overflow-y-auto overscroll-contain shadow-xl`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="post-job-dialog-title" className="text-2xl">
            Post a job
          </h2>
          <button
            type="button"
            aria-label="Close"
            disabled={isPosting}
            onClick={onClose}
            className="inline-flex size-10 items-center justify-center rounded-xl transition-colors hover:bg-indigo-soft/70"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        <label className="block">
          <span className="font-semibold">Topic / Niche</span>
          <input
            name="jobNiche"
            required
            maxLength={100}
            autoComplete="off"
            placeholder="For example: Fitness Reels, Tech reviews, Wedding highlights…"
            value={niche}
            onChange={(event) => setNiche(event.target.value)}
            className={fieldBox}
          />
        </label>

        <label className="block">
          <span className="font-semibold">What you need</span>
          <textarea
            name="jobDescription"
            required
            rows={4}
            maxLength={3000}
            placeholder="Share your editing style, pacing, captions, references, or raw footage details…"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${fieldBox} py-2.5 leading-snug`}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Platform"
            name="jobPlatform"
            value={platform}
            onChange={setPlatform}
            placeholder="Choose platform"
            options={PLATFORM_OPTIONS}
          />
          <SelectField
            label="Video length"
            name="jobLength"
            value={length}
            onChange={setLength}
            placeholder="Choose video length"
            options={LENGTH_OPTIONS}
          />
        </div>

        <div className="grid gap-2">
          <SelectField
            label="Languages"
            name="jobLanguages"
            value=""
            onChange={addLanguage}
            placeholder="Add languages for the edit…"
            options={availableLanguages.map((lang) => [lang, lang])}
          />
          {languages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {languages.map((lang) => (
                <FilterChip
                  key={lang}
                  label={lang}
                  onRemove={() => removeLanguage(lang)}
                  className="h-9 rounded-full"
                />
              ))}
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="font-semibold">Budget (₹)</span>
            <input
              name="jobBudget"
              required
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 2500"
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
              className={fieldBox}
            />
          </label>
          <label className="block">
            <span className="font-semibold">Deadline</span>
            <span className={quiet}> (optional)</span>
            <input
              name="jobDeadline"
              type="date"
              min={todayInIndia()}
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
              className={fieldBox}
            />
          </label>
        </div>

        {problem && (
          <Problem>
            <p>{problem}</p>
          </Problem>
        )}

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="submit"
            disabled={isPosting || niche.trim() === '' || description.trim() === ''}
            className={mainButton}
          >
            <Icon name="send" />
            {isPosting ? 'Posting…' : 'Publish job'}
          </button>
          <button type="button" disabled={isPosting} onClick={onClose} className={plainButton}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
