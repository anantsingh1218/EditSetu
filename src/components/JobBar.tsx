import { useState, type FormEvent } from 'react';
import { formatDate } from '../dates.ts';
import type { JobStartMode } from '../navigation.ts';
import type { Job } from '../types.ts';
import { Icon } from './Icon.tsx';
import { mainButton, pageTitle, quiet } from './parts.tsx';

// One line about the job, for example "Food · 30 seconds · by Fri, 1 Jan".
export function summarise(job: Job): string {
  const parts = [job.niche, job.length, job.platform, job.deadline && `by ${formatDate(job.deadline)}`];
  return parts.filter(Boolean).join(' · ') || job.transcript;
}

interface Props {
  job: Job | undefined;
  canUndoClear: boolean;
  isBasic: boolean; // true when the simple ranking was used
  style: string | undefined; // only edits with this style are shown
  onDescribe: (text?: string, mode?: JobStartMode) => void;
  onClear: () => void;
  onUndoClear: () => void;
  onClearStyle: () => void;
  onBackToGrid?: () => void;
}

const small = 'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-2xl px-3.5 text-base font-semibold whitespace-nowrap transition-colors';

// What the edits are ordered by + multi-option job composer.
// Slim strip on phones; rich side column beside the vertical player on laptops.
export function JobBar({
  job,
  canUndoClear,
  isBasic,
  style,
  onDescribe,
  onClear,
  onUndoClear,
  onClearStyle,
  onBackToGrid,
}: Props) {
  const [query, setQuery] = useState('');

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    onDescribe(query.trim() || undefined, 'type');
  }

  return (
    <div className="lg:py-6">
      {onBackToGrid && (
        <div className="px-4 pt-1.5 sm:px-8 lg:mb-4 lg:px-0 lg:pt-0">
          <button
            type="button"
            onClick={onBackToGrid}
            className="inline-flex min-h-10 items-center gap-1.5 text-base font-semibold transition-opacity hover:opacity-75"
          >
            <Icon name="back" className="size-5" />
            Back to Explore grid
          </button>
        </div>
      )}
      {style && (
        <div className="flex items-center justify-between gap-3 px-4 py-1.5 sm:px-8 lg:mb-6 lg:flex-col lg:items-start lg:px-0 lg:py-0">
          <p role="status" className="leading-tight">
            Showing: <span className="font-semibold first-letter:uppercase">{style}</span>
          </p>
          <button
            type="button"
            onClick={onClearStyle}
            className={`${small} border border-indigo-night/50 bg-indigo-soft hover:bg-indigo-soft/75`}
          >
            <Icon name="close" className="size-5" />
            Clear style
          </button>
        </div>
      )}

      {/* Compact strip on mobile so the vertical video fills the screen. */}
      <div
        className={`${style ? 'max-lg:hidden' : ''} flex items-center justify-between gap-2 px-4 py-1.5 sm:px-8 lg:hidden`}
      >
        <div className="min-w-0">
          {job ? (
            <p role="status" className="line-clamp-1 text-base leading-tight first-letter:uppercase">
              {summarise(job)}
            </p>
          ) : canUndoClear ? (
            <p role="status" className="text-base leading-tight">
              Job cleared.
            </p>
          ) : (
            <p className={`text-base leading-tight ${quiet}`}>Describe your job to rank matches</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {job ? (
            <button
              type="button"
              onClick={onClear}
              className={`${small} border border-indigo-night/50 bg-white hover:bg-indigo-soft/50`}
            >
              <Icon name="close" className="size-5" />
              Clear job
            </button>
          ) : canUndoClear ? (
            <button
              type="button"
              onClick={onUndoClear}
              className={`${small} border border-indigo-night/50 bg-white hover:bg-indigo-soft/50`}
            >
              Undo
            </button>
          ) : (
            <>
              <button
                type="button"
                aria-label="Describe job by voice"
                onClick={() => onDescribe(undefined, 'voice')}
                className="inline-flex size-11 items-center justify-center rounded-2xl border border-indigo-night/30 bg-white transition-colors hover:bg-indigo-soft/60"
              >
                <Icon name="mic" className="size-5" />
              </button>
              <button
                type="button"
                aria-label="Attach audio description"
                onClick={() => onDescribe(undefined, 'upload')}
                className="inline-flex size-11 items-center justify-center rounded-2xl border border-indigo-night/30 bg-white transition-colors hover:bg-indigo-soft/60"
              >
                <Icon name="upload" className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => onDescribe(undefined, 'type')}
                className={`${small} bg-marigold hover:bg-marigold/90`}
              >
                <Icon name="search" className="size-5" />
                Match
              </button>
            </>
          )}
        </div>
      </div>

      {/* Full side-column job composer on desktop beside the vertical Edits player. */}
      <div className="hidden lg:block">
        <h1 className={pageTitle}>{job ? 'Edits for your job' : 'Edits'}</h1>

        {job ? (
          <div className="mt-4 rounded-2xl border border-indigo-night/15 bg-white p-4">
            <div role="status">
              <p className="line-clamp-4 leading-snug first-letter:uppercase">{summarise(job)}</p>
              {isBasic && <p className={`mt-1 text-base ${quiet}`}>Basic matching</p>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onClear}
                className={`${small} border border-indigo-night/50 bg-white hover:bg-indigo-soft/50`}
              >
                <Icon name="close" className="size-5" />
                Clear job
              </button>
              <button
                type="button"
                onClick={() => onDescribe(undefined, 'voice')}
                className={`${small} bg-marigold hover:bg-marigold/90`}
              >
                New job
              </button>
            </div>
          </div>
        ) : (
          <>
            {canUndoClear && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-indigo-night/15 bg-white p-3.5">
                <p role="status" className="text-base">
                  Job cleared from your feed.
                </p>
                <button
                  type="button"
                  onClick={onUndoClear}
                  className={`${small} border border-indigo-night/50 bg-white hover:bg-indigo-soft/50`}
                >
                  Undo
                </button>
              </div>
            )}

            <form
              onSubmit={submitSearch}
              aria-label="Describe your editing job"
              className="mt-5 rounded-3xl border border-indigo-night/25 bg-white p-3 shadow-sm focus-within:border-indigo-night"
            >
              <label htmlFor="edits-job-search" className="sr-only">
                Describe the edit you need
              </label>
              <textarea
                id="edits-job-search"
                name="jobSearch"
                rows={3}
                autoComplete="off"
                placeholder="Describe your edit (topic, pace, captions, length)…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="w-full resize-none bg-transparent px-1 text-base leading-snug text-indigo-night outline-none placeholder:text-indigo-night/55"
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-indigo-night/10 pt-2">
                <button
                  type="button"
                  onClick={() => onDescribe(undefined, 'voice')}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors hover:bg-indigo-soft/70"
                >
                  <Icon name="mic" className="size-4" />
                  Voice
                </button>
                <button
                  type="button"
                  onClick={() => onDescribe(undefined, 'upload')}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors hover:bg-indigo-soft/70"
                >
                  <Icon name="upload" className="size-4" />
                  Attach
                </button>
                <button
                  type="button"
                  onClick={() => onDescribe(query.trim() || undefined, 'type')}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors hover:bg-indigo-soft/70"
                >
                  <Icon name="write" className="size-4" />
                  Type
                </button>
              </div>
              <button type="submit" className={`${mainButton} mt-2.5 min-h-11 w-full text-base`}>
                <Icon name="search" className="size-5" />
                Find editors
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
