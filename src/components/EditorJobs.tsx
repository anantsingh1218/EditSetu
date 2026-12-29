import { useMemo, useState, type FormEvent } from 'react';
import { formatDate } from '../dates.ts';
import type { Identity } from '../identity.ts';
import { listAllLanguages } from '../languages.ts';
import { sendApi } from '../sendApi.ts';
import type { Job, JobPitch, Reel } from '../types.ts';
import { useApi } from '../useApi.ts';
import { rupees } from './EditorDetails.tsx';
import { Icon } from './Icon.tsx';
import { Message } from './Message.tsx';
import { Problem, card, fieldBox, mainButton, plainButton, quiet } from './parts.tsx';
import { BudgetSlider } from './ui/BudgetSlider.tsx';
import { FilterChip, FilterPopover } from './ui/FilterPopover.tsx';
import { MorphText } from './ui/MorphText.tsx';
import { MotionCard } from './ui/MotionCard.tsx';
import { SearchInput } from './ui/SearchInput.tsx';
import { SelectField } from './ui/SelectField.tsx';

interface Props {
  identity: Identity;
}

const DEFAULT_PLATFORMS = ['Instagram Reels', 'YouTube Shorts', 'YouTube'];

const PITCH_STATUS = {
  pending: ['Pitch sent', 'border border-indigo-night/50'],
  hired: ['Hired — check Requests', 'bg-marigold'],
  declined: ['Declined', 'bg-indigo-soft'],
} as const;

// Live creator briefs board where editors can browse, filter, and pitch their best edit.
export function EditorJobs({ identity }: Props) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState('');
  const [language, setLanguage] = useState('');
  const [minBudget, setMinBudget] = useState(0);
  const [openPitchJobId, setOpenPitchJobId] = useState<string | null>(null);

  const jobs = useApi<Job[]>('/api/jobs/open', identity, refreshKey);
  const myPitches = useApi<JobPitch[]>('/api/my/pitches', identity, refreshKey);
  const myReels = useApi<Reel[]>('/api/my/reels', identity, refreshKey);

  const pitchesByJob = useMemo(() => {
    const map = new Map<string, JobPitch>();
    if (myPitches.status === 'ready') {
      for (const pitch of myPitches.data) map.set(pitch.jobId, pitch);
    }
    return map;
  }, [myPitches]);

  const ownReels = myReels.status === 'ready' ? myReels.data : [];

  // Derive platform and language filter options from live briefs, falling back to common defaults.
  const platformOptions = useMemo(() => {
    const set = new Set<string>();
    if (jobs.status === 'ready') {
      for (const job of jobs.data) {
        if (job.platform) set.add(job.platform);
      }
    }
    const list = set.size > 0 ? [...set].sort() : DEFAULT_PLATFORMS;
    return list.map((item): [string, string] => [item, item]);
  }, [jobs]);

  const languageOptions = useMemo(() => {
    const dynamic: string[] = [];
    if (jobs.status === 'ready') {
      for (const job of jobs.data) {
        for (const lang of job.languages ?? []) {
          if (lang) dynamic.push(lang);
        }
      }
    }
    return listAllLanguages(dynamic).map((item): [string, string] => [item, item]);
  }, [jobs]);

  const activeFilterCount = Number(Boolean(platform)) + Number(Boolean(language)) + Number(minBudget > 0);

  function resetFilters() {
    setPlatform('');
    setLanguage('');
    setMinBudget(0);
  }

  const filteredJobs = useMemo(() => {
    if (jobs.status !== 'ready') return [];
    const q = search.trim().toLowerCase();
    return jobs.data.filter((job) => {
      if (platform && job.platform?.toLowerCase() !== platform.toLowerCase()) return false;
      if (language && !(job.languages ?? []).some((lang) => lang.toLowerCase() === language.toLowerCase())) {
        return false;
      }
      if (minBudget > 0 && (job.budget ?? 0) < minBudget) return false;
      if (q) {
        const text = [job.niche, job.transcript, job.platform, ...(job.styles ?? []), ...(job.languages ?? [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, search, platform, language, minBudget]);

  return (
    <div className="grid gap-6">
      {/* Creative hero matching the Creator Explore screen */}
      <div className="mx-auto w-full max-w-3xl text-center">
        <h1 className="text-4xl leading-[1.08] sm:text-5xl lg:text-6xl">
          Pitch your edits to{' '}
          <MorphText words={['ready creators', 'live briefs', 'fresh channels', 'paid projects']} />
        </h1>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <SearchInput
            id="job-board-search"
            name="jobBoardSearch"
            label="Search live creator briefs"
            placeholder="Search topic, style, platform, or language…"
            value={search}
            onChange={setSearch}
          />
          <FilterPopover activeCount={activeFilterCount} onReset={resetFilters} align="right">
            <SelectField
              label="Platform"
              name="jobFilterPlatform"
              value={platform}
              onChange={setPlatform}
              placeholder="All platforms"
              options={platformOptions}
            />
            <SelectField
              label="Language"
              name="jobFilterLanguage"
              value={language}
              onChange={setLanguage}
              placeholder="All languages"
              options={languageOptions}
            />
            <BudgetSlider
              label="Minimum budget"
              name="jobFilterBudget"
              value={minBudget}
              onChange={setMinBudget}
              mode="min"
            />
          </FilterPopover>
        </div>

        {/* Removable active filter pills */}
        {activeFilterCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {platform && (
              <FilterChip label={platform} onRemove={() => setPlatform('')} className="h-8 rounded-full" />
            )}
            {language && (
              <FilterChip label={language} onRemove={() => setLanguage('')} className="h-8 rounded-full" />
            )}
            {minBudget > 0 && (
              <FilterChip
                label={`${rupees.format(minBudget)}+`}
                onRemove={() => setMinBudget(0)}
                className="h-8 rounded-full"
              />
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="px-2 text-sm font-semibold underline underline-offset-4 transition-opacity hover:opacity-75"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {jobs.status === 'loading' && <Message title="Loading live briefs…" />}
      {jobs.status === 'error' && <Message title="Briefs did not load" text={jobs.message} />}
      {jobs.status === 'ready' && filteredJobs.length === 0 && (
        <Message
          title={activeFilterCount > 0 || search.trim() ? 'No briefs match these filters' : 'No live creator briefs right now'}
        />
      )}

      {filteredJobs.length > 0 && (
        <ul className="grid gap-4">
          {filteredJobs.map((job, index) => {
            const existingPitch = pitchesByJob.get(job.id);
            const isPitching = openPitchJobId === job.id;
            const tags = [
              job.length,
              job.platform,
              ...(job.styles ?? []).slice(0, 3),
              ...(job.languages ?? []).slice(0, 2),
            ].filter(Boolean) as string[];

            return (
              <li key={job.id}>
                <MotionCard index={index} className={`${card} grid gap-3`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-2xl first-letter:uppercase">{job.niche || 'Video editing job'}</h2>
                      {job.deadline && (
                        <p className={`text-base ${quiet}`}>Needed by {formatDate(job.deadline)}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {job.budget && (
                        <span className="rounded-full bg-indigo-soft px-3 py-0.5 text-base font-semibold tabular-nums">
                          Budget {rupees.format(job.budget)}
                        </span>
                      )}
                      {existingPitch && (
                        <span
                          className={`rounded-full px-3 py-0.5 text-base font-semibold ${PITCH_STATUS[existingPitch.status][1]}`}
                        >
                          {PITCH_STATUS[existingPitch.status][0]}
                        </span>
                      )}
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

                  {!existingPitch && !isPitching && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setOpenPitchJobId(job.id)}
                        className={`${mainButton} min-h-11 px-5 text-base`}
                      >
                        <Icon name="send" className="size-5" />
                        Pitch for this job
                      </button>
                    </div>
                  )}

                  {!existingPitch && isPitching && (
                    <PitchForm
                      job={job}
                      identity={identity}
                      ownReels={ownReels}
                      onCancel={() => setOpenPitchJobId(null)}
                      onSent={() => {
                        setOpenPitchJobId(null);
                        setRefreshKey((n) => n + 1);
                      }}
                    />
                  )}
                </MotionCard>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function PitchForm({
  job,
  identity,
  ownReels,
  onCancel,
  onSent,
}: {
  job: Job;
  identity: Identity;
  ownReels: Reel[];
  onCancel: () => void;
  onSent: () => void;
}) {
  const [price, setPrice] = useState(job.budget ? String(job.budget) : '');
  const [days, setDays] = useState('2');
  const [sampleReelId, setSampleReelId] = useState(ownReels[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const proposedPrice = Number(price.replace(/[₹,\s]/g, ''));
    const turnaroundDays = Number(days.trim());
    if (!Number.isInteger(proposedPrice) || proposedPrice < 1) {
      return setProblem('Enter your proposed price in whole rupees.');
    }
    if (!Number.isInteger(turnaroundDays) || turnaroundDays < 1 || turnaroundDays > 60) {
      return setProblem('Enter a turnaround time from 1 to 60 days.');
    }

    setIsSending(true);
    setProblem(null);
    try {
      await sendApi<JobPitch>(`/api/jobs/${encodeURIComponent(job.id)}/pitches`, identity, {
        proposedPrice,
        turnaroundDays,
        note: note.trim(),
        sampleReelId: sampleReelId || undefined,
      });
      onSent();
    } catch (error) {
      setProblem((error as Error).message);
      setIsSending(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="mt-2 grid gap-3 rounded-2xl border border-indigo-night/15 bg-cream p-4 sm:grid-cols-2"
    >
      <label className="block">
        <span className="text-base font-semibold">Your price (₹)</span>
        <input
          name="proposedPrice"
          required
          inputMode="numeric"
          autoComplete="off"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          className={fieldBox}
        />
      </label>
      <label className="block">
        <span className="text-base font-semibold">Turnaround (days)</span>
        <input
          name="turnaroundDays"
          required
          inputMode="numeric"
          autoComplete="off"
          value={days}
          onChange={(event) => setDays(event.target.value)}
          className={fieldBox}
        />
      </label>
      {ownReels.length > 0 && (
        <SelectField
          label="Attach one of your edits as a sample"
          name="sampleReelId"
          value={sampleReelId}
          onChange={setSampleReelId}
          placeholder="No sample attached"
          options={ownReels.map((reel) => [reel.title, reel.id])}
          className="sm:col-span-2"
        />
      )}
      <label className="block sm:col-span-2">
        <span className="text-base font-semibold">Your pitch</span>
        <textarea
          name="pitchNote"
          required
          minLength={5}
          maxLength={600}
          rows={3}
          placeholder="Explain why your editing style fits this creator's brief…"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className={`${fieldBox} py-2.5`}
        />
      </label>
      {problem && (
        <div className="sm:col-span-2">
          <Problem>
            <p>{problem}</p>
          </Problem>
        </div>
      )}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={isSending || note.trim().length < 5}
          className={`${mainButton} min-h-11 px-5 text-base`}
        >
          <Icon name="send" className="size-5" />
          {isSending ? 'Sending…' : 'Send pitch'}
        </button>
        <button
          type="button"
          disabled={isSending}
          onClick={onCancel}
          className={`${plainButton} min-h-11 px-4 text-base`}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
