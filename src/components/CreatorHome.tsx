import { Cpu, Dumbbell, Flame, Heart, Plane, Sparkles, Star } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { filterEdits, getPosterUrl, getStyles, listLanguages, listSoftware, listStyles } from '../browse.ts';
import { listAllLanguages } from '../languages.ts';
import type { FeedReel } from '../types.ts';
import type { ApiState } from '../useApi.ts';
import { useReducedMotion } from '../useReducedMotion.ts';
import { rupees, SampleLabel } from './EditorDetails.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { LegalFooter } from './LegalFooter.tsx';
import { Message } from './Message.tsx';
import { card, mainButton, plainButton, quiet } from './parts.tsx';
import { BudgetSlider } from './ui/BudgetSlider.tsx';
import { FilterChip, FilterPopover } from './ui/FilterPopover.tsx';
import { MorphText } from './ui/MorphText.tsx';
import { MotionCard } from './ui/MotionCard.tsx';
import { SearchInput } from './ui/SearchInput.tsx';
import { SelectField } from './ui/SelectField.tsx';

// Extra editing styles creators can browse or launch a match for beyond current sample edits.
const EXTRA_STYLES = [
  'cinematic',
  'color grading',
  'motion graphics',
  'beat sync',
  'minimalist',
  'vlog',
  'podcast clips',
  'product promo',
  'wedding highlights',
  'talking head',
];

// Visual category showcase cards so Explore feels rich and immediately browsable.
const CATEGORIES = [
  { id: 'food', label: 'Food & Cafes', query: 'food', icon: Flame },
  { id: 'travel', label: 'Travel & Vlogs', query: 'travel', icon: Plane },
  { id: 'gym', label: 'Fitness & Gym', query: 'gym', icon: Dumbbell },
  { id: 'tech', label: 'Tech & SaaS', query: 'tech', icon: Cpu },
  { id: 'cinematic', label: 'Cinematic', query: 'cinematic', icon: Sparkles },
] as const;

const SAVED_EDITORS_KEY = 'editsetu-saved-editors';

function readSavedEditors(): Set<string> {
  try {
    const raw = localStorage.getItem(SAVED_EDITORS_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    // Ignore storage errors.
  }
  return new Set();
}

const STEPS: { title: string; text: string; icon: IconName }[] = [
  { title: 'Watch & filter', text: 'Preview real edits on hover, filter by language, software, style or budget.', icon: 'reels' },
  { title: 'Chat & pitch with AI', text: 'Message editors you like, share reference files, and turn raw voice or text ideas into a clear brief.', icon: 'chat' },
  { title: 'Hire safely', text: 'Agree on your brief in chat, pay from your wallet or Direct UPI, and review drafts in-app.', icon: 'hire' },
];

interface Props {
  style: string | undefined;
  feed: ApiState<FeedReel[]>;
  onSelectStyle: (style: string | undefined) => void;
  onOpenSwipe: (reelId?: string) => void;
  onOpenProfile: (reel: FeedReel) => void;
  onHire: (reel: FeedReel) => void;
}

export function CreatorHome({
  style,
  feed,
  onSelectStyle,
  onOpenSwipe,
  onOpenProfile,
  onHire,
}: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [language, setLanguage] = useState('');
  const [software, setSoftware] = useState('');
  const [maxBudget, setMaxBudget] = useState<number | undefined>(undefined);
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedEditors, setSavedEditors] = useState<Set<string>>(() => readSavedEditors());
  const [showMoreStyles, setShowMoreStyles] = useState(false);

  function toggleSavedEditor(editorId: string) {
    setSavedEditors((prev) => {
      const next = new Set(prev);
      if (next.has(editorId)) next.delete(editorId);
      else next.add(editorId);
      try {
        localStorage.setItem(SAVED_EDITORS_KEY, JSON.stringify([...next]));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }

  const reels = useMemo(() => (feed.status === 'ready' ? feed.data : []), [feed]);
  const feedStyles = useMemo(() => listStyles(reels), [reels]);
  const feedStyleSet = useMemo(() => new Set(feedStyles), [feedStyles]);
  const languages = useMemo(() => listAllLanguages(listLanguages(reels)), [reels]);
  const softwareList = useMemo(() => listSoftware(reels), [reels]);

  const displayedStyles = showMoreStyles
    ? [...feedStyles, ...EXTRA_STYLES.filter((item) => !feedStyleSet.has(item))]
    : feedStyles;

  const filteredReels = useMemo(() => {
    const base = filterEdits(reels, {
      style,
      language: language || undefined,
      software: software || undefined,
      maxBudget,
      query: searchQuery || undefined,
    });
    return savedOnly ? base.filter((reel) => savedEditors.has(reel.editorId)) : base;
  }, [reels, style, language, software, maxBudget, searchQuery, savedOnly, savedEditors]);

  const popoverFilterCount =
    Number(Boolean(language)) +
    Number(Boolean(software)) +
    Number(maxBudget !== undefined);

  const hasActiveFilters = Boolean(style || popoverFilterCount > 0 || savedOnly || searchQuery.trim());

  function resetPopoverFilters() {
    setLanguage('');
    setSoftware('');
    setMaxBudget(undefined);
  }

  function resetFilters() {
    onSelectStyle(undefined);
    resetPopoverFilters();
    setSavedOnly(false);
    setSearchQuery('');
  }

  function pickStyleChip(next: string) {
    if (next === style) {
      onSelectStyle(undefined);
      return;
    }
    if (feedStyleSet.has(next)) onSelectStyle(next);
    else setSearchQuery(next);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-12 sm:px-8 lg:pt-10">
      {/* Clean centered hero + instant live search */}
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-4xl leading-[1.08] sm:text-5xl lg:text-6xl">
          Find your editor by their{' '}
          <MorphText words={['real work', 'fast cuts', 'bold captions', 'clean pacing']} />
        </h1>

        <div className="mt-5 flex items-center">
          <SearchInput
            id="explore-search"
            name="exploreSearch"
            label="Search edits, styles, software, or editors"
            placeholder="Search style, city, software, or editor…"
            value={searchQuery}
            onChange={setSearchQuery}
          />
        </div>
      </div>

      {/* Curated Category Showcase Strip */}
      <div
        aria-label="Browse categories"
        className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5"
      >
        {CATEGORIES.map((cat) => {
          const CatIcon = cat.icon;
          const isActive = searchQuery.trim().toLowerCase() === cat.query;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setSearchQuery(isActive ? '' : cat.query)}
              className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left text-sm font-semibold transition-all sm:text-base ${
                isActive
                  ? 'border-indigo-night bg-indigo-soft text-indigo-night ring-2 ring-marigold'
                  : 'border-indigo-night/15 bg-white text-indigo-night hover:border-indigo-night/40 hover:bg-indigo-soft/30'
              }`}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-marigold/25 text-indigo-night">
                <CatIcon aria-hidden="true" className="size-4.5" />
              </span>
              <span className="truncate">{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Sticky multi-filter bar (Fiverr + Contra pattern) */}
      <div className="sticky top-0 z-20 -mx-4 mt-8 border-y border-indigo-night/15 bg-cream/95 px-4 py-3 backdrop-blur-sm sm:-mx-8 sm:px-8">
        {/* Row 1: Style/topic pills */}
        {displayedStyles.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-2 [scrollbar-width:none]">
            <button
              type="button"
              aria-pressed={!style}
              onClick={() => onSelectStyle(undefined)}
              className="min-h-10 shrink-0 rounded-full border border-indigo-night/40 bg-white px-4 text-base font-semibold transition-colors hover:bg-indigo-soft/60 aria-pressed:border-indigo-night aria-pressed:bg-indigo-night aria-pressed:text-cream"
            >
              All styles
            </button>
            {displayedStyles.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={style === item}
                onClick={() => pickStyleChip(item)}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-base font-semibold transition-colors first-letter:uppercase hover:bg-indigo-soft/60 aria-pressed:border-indigo-night aria-pressed:bg-indigo-night aria-pressed:text-cream ${
                  feedStyleSet.has(item)
                    ? 'border-indigo-night/35 bg-white'
                    : 'border-dashed border-indigo-night/30 bg-cream'
                }`}
              >
                {item}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowMoreStyles((open) => !open)}
              className="min-h-10 shrink-0 rounded-full border border-indigo-night/30 bg-indigo-soft/60 px-4 text-base font-semibold transition-colors hover:bg-indigo-soft"
            >
              {showMoreStyles ? 'Less' : '+ More styles'}
            </button>
          </div>
        )}

        {/* Row 2: Organised Filters popover + active chips + Grid/Swipe view switch */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <FilterPopover
              activeCount={popoverFilterCount}
              onReset={resetPopoverFilters}
              align="left"
              buttonClassName="h-10 rounded-xl px-3.5"
            >
              <SelectField
                label="Language"
                name="filterLanguage"
                value={language}
                onChange={setLanguage}
                placeholder="All languages"
                options={languages.map((item) => [item, item])}
              />
              <SelectField
                label="Software"
                name="filterSoftware"
                value={software}
                onChange={setSoftware}
                placeholder="All software"
                options={softwareList.map((item) => [item, item])}
              />
              <BudgetSlider
                label="Maximum budget"
                name="filterBudget"
                value={maxBudget ?? 0}
                onChange={(val) => setMaxBudget(val > 0 ? val : undefined)}
                mode="max"
              />
            </FilterPopover>

            <button
              type="button"
              aria-pressed={savedOnly}
              onClick={() => setSavedOnly((prev) => !prev)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-base font-semibold transition-colors ${
                savedOnly
                  ? 'border-indigo-night bg-indigo-soft text-indigo-night'
                  : 'border-indigo-night/35 bg-white text-indigo-night hover:bg-indigo-soft/50'
              }`}
            >
              <Heart
                aria-hidden="true"
                className={`size-4 ${savedOnly || savedEditors.size > 0 ? 'fill-marigold text-marigold' : ''}`}
              />
              <span>Saved{savedEditors.size > 0 ? ` (${savedEditors.size})` : ''}</span>
            </button>

            {language && <FilterChip label={language} onRemove={() => setLanguage('')} />}
            {software && <FilterChip label={software} onRemove={() => setSoftware('')} />}
            {maxBudget !== undefined && (
              <FilterChip label={`Up to ${rupees.format(maxBudget)}`} onRemove={() => setMaxBudget(undefined)} />
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-10 items-center px-2 text-base font-semibold underline underline-offset-4 transition-opacity hover:opacity-75"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => onOpenSwipe(filteredReels[0]?.id)}
              disabled={filteredReels.length === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-indigo-night/40 bg-white px-3.5 text-base font-semibold transition-colors hover:bg-indigo-soft/60 disabled:opacity-50"
            >
              <Icon name="reels" className="size-5" />
              Swipe view
            </button>
          </div>
        </div>
      </div>

      {/* Unified Edits Grid (Behance hover-to-play + Fiverr trust/pricing cards) */}
      <section aria-label="Explore edits" className="mt-6">
        {feed.status === 'loading' && <Message title="Loading edits…" />}
        {feed.status === 'error' && <Message title="Edits did not load" text={feed.message} />}
        {feed.status === 'ready' && filteredReels.length === 0 && (
          <div className={`${card} flex flex-col items-start gap-3`}>
            <Message
              title="No edits match these filters"
              text="Try resetting your filters or searching for another style or tool."
            />
            {hasActiveFilters && (
              <button type="button" onClick={resetFilters} className={plainButton}>
                Reset filters
              </button>
            )}
          </div>
        )}

        {filteredReels.length > 0 && (
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filteredReels.map((reel, index) => (
              <li key={reel.id}>
                <EditCard
                  index={index}
                  reel={reel}
                  isSaved={savedEditors.has(reel.editorId)}
                  onToggleSave={() => toggleSavedEditor(reel.editorId)}
                  onWatch={() => onOpenSwipe(reel.id)}
                  onOpenProfile={() => onOpenProfile(reel)}
                  onHire={() => onHire(reel)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Compact How It Works strip + Legal Footer */}
      <section className="mt-14">
        <h2 className="mb-4 text-2xl lg:text-3xl">How EditSetu works</h2>
        <ol className="grid gap-5 sm:grid-cols-3 sm:gap-8">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3 border-t border-indigo-night/15 pt-4 sm:block">
              <Icon name={step.icon} className="size-8" />
              <div className="sm:mt-2">
                <h3 className="font-display text-xl leading-tight font-bold">
                  {index + 1}. {step.title}
                </h3>
                <p className={`mt-1 text-base ${quiet}`}>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-12">
        <LegalFooter />
      </div>
    </div>
  );
}

// Behance-style hover-to-play video card with Fiverr trust & pricing signals.
function EditCard({
  index,
  reel,
  isSaved,
  onToggleSave,
  onWatch,
  onOpenProfile,
  onHire,
}: {
  index: number;
  reel: FeedReel;
  isSaved: boolean;
  onToggleSave: () => void;
  onWatch: () => void;
  onOpenProfile: () => void;
  onHire: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isHovering, setIsHovering] = useState(false);
  const { editor } = reel;
  const poster = getPosterUrl(reel.videoUrl);
  const pills = [...getStyles(reel).slice(0, 2), ...editor.software.slice(0, 1)];

  useEffect(() => {
    const video = videoRef.current;
    if (!video || reducedMotion) return;
    if (isHovering) {
      video.muted = true;
      void video.play().catch(() => {});
    } else {
      video.pause();
      video.currentTime = 0;
    }
  }, [isHovering, reducedMotion]);

  return (
    <MotionCard
      index={index}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-indigo-night/15 bg-white shadow-xs transition-[border-color,box-shadow] hover:border-indigo-night/40 hover:shadow-md"
    >
      {/* Hover-to-play vertical preview; click opens full-screen Swipe view */}
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-indigo-night">
        <button
          type="button"
          onClick={onWatch}
          onMouseEnter={() => setIsHovering(true)}
          onMouseLeave={() => setIsHovering(false)}
          aria-label={`Watch ${reel.title} by ${editor.name}`}
          className="group relative h-full w-full text-left"
        >
          <video
            ref={videoRef}
            src={reel.videoUrl}
            poster={poster}
            muted
            loop
            playsInline
            preload={isHovering ? 'auto' : 'metadata'}
            className="h-full w-full object-cover object-bottom"
          />

          {/* Top trust / match badges */}
          <div className="pointer-events-none absolute inset-x-2.5 top-2.5 right-12 flex flex-wrap items-center gap-1.5">
            {reel.match?.label && (
              <span className="rounded-full bg-marigold px-2.5 py-0.5 text-sm font-semibold text-indigo-night">
                {reel.match.label}
              </span>
            )}
            {reel.verification?.status === 'verified' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-marigold px-2.5 py-0.5 text-sm font-semibold text-indigo-night">
                <Icon name="check" className="size-3.5" />
                Verified work
              </span>
            )}
            {editor.isSample && <SampleLabel />}
          </div>

          {/* Bottom play pill */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-indigo-night/85 to-transparent px-3 pt-8 pb-2.5 text-cream">
            <p className="truncate text-base font-semibold">{reel.title}</p>
            <p className="text-sm text-cream/80">{isHovering && !reducedMotion ? 'Playing preview…' : 'Tap to watch full screen'}</p>
          </div>
        </button>

        {/* Save / Shortlist heart button */}
        <button
          type="button"
          aria-label={isSaved ? `Remove ${editor.name} from saved` : `Save ${editor.name}`}
          aria-pressed={isSaved}
          onClick={onToggleSave}
          className="absolute top-2.5 right-2.5 grid size-9 place-items-center rounded-full bg-indigo-night/65 text-cream backdrop-blur-xs transition-transform hover:scale-105 hover:bg-indigo-night/85"
        >
          <Heart aria-hidden="true" className={`size-4.5 ${isSaved ? 'fill-marigold text-marigold' : ''}`} />
        </button>
      </div>

      {/* Card details & quick Message footer */}
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onOpenProfile}
            className="min-w-0 truncate text-left font-display text-xl leading-tight font-bold underline decoration-marigold decoration-2 underline-offset-4 transition-opacity hover:opacity-80"
          >
            {editor.name}
          </button>
          {editor.rating ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums">
              <Star aria-hidden="true" className="size-3.5 fill-marigold text-marigold" />
              {editor.rating.toFixed(1)}
              {editor.reviewCount ? <span className={`font-normal ${quiet}`}>({editor.reviewCount})</span> : null}
            </span>
          ) : (
            <span className={`shrink-0 text-sm font-semibold tabular-nums ${quiet}`}>
              {editor.turnaroundDays}d delivery
            </span>
          )}
        </div>

        <p className={`mt-1 text-sm leading-snug ${quiet}`}>
          {editor.city} · {editor.languages.join(', ')}
        </p>

        {(editor.completedOrders || editor.responseTime) && (
          <p className={`mt-1 text-xs font-semibold tabular-nums ${quiet}`}>
            {[
              editor.completedOrders ? `${editor.completedOrders} orders` : null,
              `${editor.turnaroundDays}d delivery`,
              editor.responseTime ? `Replies ${editor.responseTime}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}

        {reel.match?.reason && (
          <p className="mt-2 rounded-xl bg-indigo-soft/70 px-2.5 py-1.5 text-sm leading-snug">{reel.match.reason}</p>
        )}

        {pills.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1">
            {pills.map((pill) => (
              <li
                key={pill}
                className="rounded-full border border-indigo-night/20 bg-cream px-2.5 py-0.5 text-sm first-letter:uppercase"
              >
                {pill}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-indigo-night/10 pt-3">
          <div>
            <p className={`text-xs uppercase tracking-wide ${quiet}`}>Starting at</p>
            <p className="font-display text-xl leading-none font-bold tabular-nums">
              {rupees.format(editor.startingRate)}
            </p>
          </div>
          <button
            type="button"
            disabled={!editor.available}
            onClick={onHire}
            className={`${mainButton} min-h-10 px-4 text-base`}
          >
            {editor.available ? 'Message' : 'Busy'}
          </button>
        </div>
      </div>
    </MotionCard>
  );
}
