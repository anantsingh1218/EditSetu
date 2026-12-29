import { useEffect, useState, type FormEvent } from 'react';
import { getPosterUrl } from '../browse.ts';
import type { Identity } from '../identity.ts';
import { ALL_LANGUAGES } from '../languages.ts';
import { sendApi } from '../sendApi.ts';
import type { Brief, Editor, EditorReviews, MonthlyBundle, Reel, ReelAnalysis, ServiceAddon } from '../types.ts';
import { useApi } from '../useApi.ts';
import { Details, EditorDetails, rupees } from './EditorDetails.tsx';
import { StatusLabel } from './hire/BriefSections.tsx';
import { EditorRequest } from './hire/EditorRequest.tsx';
import { starsText } from './hire/RequestReview.tsx';
import { Icon } from './Icon.tsx';
import { Message } from './Message.tsx';
import { Problem, card, fieldBox, mainButton, pageTitle, plainButton, quiet } from './parts.tsx';
import { FilterChip } from './ui/FilterPopover.tsx';
import { SelectField } from './ui/SelectField.tsx';

interface Props {
  identity: Identity;
}

const POPULAR_ADDONS: ServiceAddon[] = [
  { label: 'Express 24h delivery', price: 500 },
  { label: 'Custom thumbnail', price: 300 },
  { label: 'Multi-language subtitles', price: 400 },
  { label: 'Source project files', price: 800 },
];

const POPULAR_SOFTWARE = [
  'Premiere Pro',
  'DaVinci Resolve',
  'After Effects',
  'CapCut',
  'Final Cut Pro',
  'VN',
  'Motion',
];

export function MyProfile({ identity }: Props) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const profile = useApi<Editor>('/api/my/profile', identity, refreshKey);
  const reels = useApi<Reel[]>('/api/my/reels', identity, refreshKey);
  const reviews = useApi<EditorReviews>(
    profile.status === 'ready' ? `/api/editors/${encodeURIComponent(profile.data.id)}/reviews` : null,
    identity,
    refreshKey,
  );

  if (profile.status === 'loading') return <Message title="Loading your profile…" />;
  if (profile.status === 'error') return <Message title="Your profile did not load" text={profile.message} />;

  if (isEditing) {
    return (
      <div className="grid gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className={pageTitle}>Edit profile</h1>
          <button type="button" onClick={() => setIsEditing(false)} className={`${plainButton} min-h-11 px-4 text-base`}>
            Cancel
          </button>
        </div>
        <EditProfileForm
          identity={identity}
          editor={profile.data}
          onSaved={() => {
            setIsEditing(false);
            setSavedNote(true);
            setRefreshKey((n) => n + 1);
          }}
          onCancel={() => setIsEditing(false)}
        />
      </div>
    );
  }

  const editList = reels.status === 'ready' ? reels.data : [];
  const verifiedCount = editList.filter((item) => item.verification?.status === 'verified').length;

  return (
    <div className="grid gap-5">
      {savedNote && (
        <p role="status" className="rounded-2xl border border-indigo-night/15 bg-indigo-soft px-4 py-3 font-semibold">
          Profile saved.
        </p>
      )}

      <EditorDetails
        editor={profile.data}
        isSelf
        action={
          <button
            type="button"
            onClick={() => {
              setSavedNote(false);
              setIsEditing(true);
            }}
            className={`${plainButton} min-h-11 px-4 text-base`}
          >
            <Icon name="write" className="size-5" />
            Edit profile
          </button>
        }
      />

      {/* Portfolio & reviews snapshot — matches what creators evaluate */}
      <div className="grid gap-4 sm:grid-cols-2">
        <section className={card}>
          <h3 className="font-display text-lg font-bold">Portfolio snapshot</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-indigo-night/15 bg-cream/70 p-3">
              <p className={`text-sm ${quiet}`}>Uploaded edits</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{editList.length}</p>
            </div>
            <div className="rounded-xl border border-indigo-night/15 bg-cream/70 p-3">
              <p className={`text-sm ${quiet}`}>Verified work</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{verifiedCount}</p>
            </div>
          </div>
        </section>

        <section className={card}>
          <h3 className="font-display text-lg font-bold">Verified reviews</h3>
          {reviews.status === 'ready' && reviews.data.count > 0 ? (
            <div className="mt-3">
              <p className="font-display text-2xl font-bold tabular-nums">
                {reviews.data.averageRating} ★{' '}
                <span className={`font-sans text-base font-normal ${quiet}`}>
                  ({reviews.data.count} {reviews.data.count === 1 ? 'review' : 'reviews'})
                </span>
              </p>
              {reviews.data.reviews.at(-1) && (
                <p className={`mt-2 line-clamp-2 text-sm ${quiet}`}>
                  {starsText(reviews.data.reviews.at(-1)!.rating)} {reviews.data.reviews.at(-1)!.comment}
                </p>
              )}
            </div>
          ) : (
            <p className={`mt-3 text-base ${quiet}`}>
              Completed jobs with approved deliveries unlock verified creator reviews here.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function parseOptionalRupees(raw: string): number | null {
  const cleaned = raw.replace(/[₹,\s]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isInteger(num) && num >= 1 ? num : Number.NaN;
}

function EditProfileForm({
  identity,
  editor,
  onSaved,
  onCancel,
}: {
  identity: Identity;
  editor: Editor;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [city, setCity] = useState(editor.city);
  const [bio, setBio] = useState(editor.bio ?? '');
  const [languages, setLanguages] = useState<string[]>(editor.languages);
  const [software, setSoftware] = useState<string[]>(editor.software);
  const [customSoftware, setCustomSoftware] = useState('');
  const [shortRate, setShortRate] = useState(String(editor.rateCard?.shortForm ?? editor.startingRate));
  const [mediumRate, setMediumRate] = useState(
    editor.rateCard?.mediumVideo ? String(editor.rateCard.mediumVideo) : '',
  );
  const [longRate, setLongRate] = useState(editor.rateCard?.longForm ? String(editor.rateCard.longForm) : '');
  const [addons, setAddons] = useState<ServiceAddon[]>(editor.addons ?? []);
  const [addonLabel, setAddonLabel] = useState('');
  const [addonPrice, setAddonPrice] = useState('');
  const [bundles, setBundles] = useState<MonthlyBundle[]>(editor.bundles ?? []);
  const [bundleTitle, setBundleTitle] = useState('');
  const [bundleVideos, setBundleVideos] = useState('4');
  const [bundlePrice, setBundlePrice] = useState('');
  const [bundleDesc, setBundleDesc] = useState('');
  const [turnaroundDays, setTurnaroundDays] = useState(String(editor.turnaroundDays));
  const [upiId, setUpiId] = useState(editor.upiId ?? '');
  const [available, setAvailable] = useState(editor.available);
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const availableLanguages = ALL_LANGUAGES.filter(
    (lang) => !languages.some((chosen) => chosen.toLowerCase() === lang.toLowerCase()),
  );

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

  function toggleSoftware(tool: string) {
    setSoftware((prev) =>
      prev.some((item) => item.toLowerCase() === tool.toLowerCase())
        ? prev.filter((item) => item.toLowerCase() !== tool.toLowerCase())
        : prev.length < 10
          ? [...prev, tool]
          : prev,
    );
  }

  function addCustomSoftware() {
    const trimmed = customSoftware.trim();
    if (!trimmed) return;
    if (software.length >= 10) return setProblem('You can list up to 10 tools.');
    if (!software.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setSoftware((prev) => [...prev, trimmed]);
    }
    setCustomSoftware('');
  }

  function addAddonItem(label: string, rawPrice: string | number) {
    const cleanLabel = label.trim();
    const numPrice = typeof rawPrice === 'number' ? rawPrice : Number(rawPrice.replace(/[₹,\s]/g, ''));
    if (!cleanLabel) return setProblem('Enter a name for the add-on.');
    if (!Number.isInteger(numPrice) || numPrice < 1) return setProblem('Enter add-on price in whole rupees.');
    if (addons.length >= 6) return setProblem('You can list up to 6 add-ons.');
    if (addons.some((item) => item.label.toLowerCase() === cleanLabel.toLowerCase())) return;
    setAddons((prev) => [...prev, { label: cleanLabel, price: numPrice }]);
    setAddonLabel('');
    setAddonPrice('');
    setProblem(null);
  }

  function addBundleItem() {
    const cleanTitle = bundleTitle.trim();
    const videosPerMonth = Number(bundleVideos.trim());
    const price = Number(bundlePrice.replace(/[₹,\s]/g, ''));
    if (!cleanTitle) return setProblem('Enter a title for the monthly bundle.');
    if (!Number.isInteger(videosPerMonth) || videosPerMonth < 1 || videosPerMonth > 60) {
      return setProblem('Enter between 1 and 60 videos per month.');
    }
    if (!Number.isInteger(price) || price < 1) return setProblem('Enter bundle price in whole rupees.');
    if (bundles.length >= 4) return setProblem('You can list up to 4 monthly bundles.');
    const desc = bundleDesc.trim();
    setBundles((prev) => [...prev, { title: cleanTitle, videosPerMonth, price, ...(desc ? { description: desc } : {}) }]);
    setBundleTitle('');
    setBundleVideos('4');
    setBundlePrice('');
    setBundleDesc('');
    setProblem(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (languages.length === 0) return setProblem('Pick at least one language.');

    const shortForm = parseOptionalRupees(shortRate);
    const mediumVideo = parseOptionalRupees(mediumRate);
    const longForm = parseOptionalRupees(longRate);

    if (Number.isNaN(shortForm) || Number.isNaN(mediumVideo) || Number.isNaN(longForm)) {
      return setProblem('Enter pricing tiers in whole rupees.');
    }
    const tiers = [shortForm, mediumVideo, longForm].filter((v): v is number => v !== null);
    if (tiers.length === 0) {
      return setProblem('Enter at least one video-length rate (for example, Short-form).');
    }
    const days = Number(turnaroundDays.trim());
    if (!Number.isInteger(days) || days < 1 || days > 60) {
      return setProblem('Enter a turnaround time from 1 to 60 days.');
    }

    setIsSaving(true);
    setProblem(null);
    try {
      await sendApi<Editor>('/api/my/profile', identity, {
        city: city.trim(),
        bio: bio.trim() || null,
        languages,
        software,
        startingRate: Math.min(...tiers),
        rateCard: { shortForm, mediumVideo, longForm },
        addons,
        bundles,
        turnaroundDays: days,
        upiId: upiId.trim() || null,
        available,
      });
      onSaved();
    } catch (error) {
      setProblem((error as Error).message);
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className={`${card} grid gap-6`}>
      {/* Basics */}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="font-semibold">Short bio</span>
          <span className={quiet}> (up to 300 characters — tell creators what you edit best)</span>
          <textarea
            name="bio"
            rows={3}
            maxLength={300}
            placeholder="For example: Fast-paced Instagram Reels & YouTube Shorts with crisp sound design and bold captions…"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            className={`${fieldBox} py-2.5`}
          />
        </label>

        <label className="block">
          <span className="font-semibold">City</span>
          <input
            name="city"
            required
            maxLength={80}
            autoComplete="off"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            className={fieldBox}
          />
        </label>

        <label className="block">
          <span className="font-semibold">Typical turnaround (days)</span>
          <input
            name="turnaroundDays"
            required
            inputMode="numeric"
            autoComplete="off"
            value={turnaroundDays}
            onChange={(event) => setTurnaroundDays(event.target.value)}
            className={fieldBox}
          />
        </label>
      </div>

      {/* Pricing by video length */}
      <fieldset className="grid gap-3 border-t border-indigo-night/15 pt-5">
        <legend className="font-display text-xl font-bold">Pricing by video length (₹)</legend>
        <p className={`text-sm ${quiet}`}>
          Set rates for the formats you edit. Leave any tier blank to show “Custom quote”.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-sm font-semibold">Short-form (up to 60s)</span>
            <input
              name="shortFormRate"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 1500"
              value={shortRate}
              onChange={(event) => setShortRate(event.target.value)}
              className={fieldBox}
            />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Medium (1–5 min)</span>
            <input
              name="mediumVideoRate"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 3500"
              value={mediumRate}
              onChange={(event) => setMediumRate(event.target.value)}
              className={fieldBox}
            />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Long-form (5–15 min+)</span>
            <input
              name="longFormRate"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 7000"
              value={longRate}
              onChange={(event) => setLongRate(event.target.value)}
              className={fieldBox}
            />
          </label>
        </div>
      </fieldset>

      {/* Quick add-ons */}
      <div className="grid gap-3 border-t border-indigo-night/15 pt-5">
        <p className="font-display text-xl font-bold">Quick add-ons (optional)</p>
        <div className="flex flex-wrap gap-2">
          {POPULAR_ADDONS.filter((p) => !addons.some((a) => a.label.toLowerCase() === p.label.toLowerCase())).map(
            (preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => addAddonItem(preset.label, preset.price)}
                className="min-h-9 rounded-full border border-dashed border-indigo-night/35 bg-cream px-3 text-sm font-semibold text-indigo-night transition-colors hover:bg-indigo-soft/60"
              >
                + {preset.label} ({rupees.format(preset.price)})
              </button>
            ),
          )}
        </div>
        {addons.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {addons.map((addon) => (
              <FilterChip
                key={addon.label}
                label={`${addon.label} · +${rupees.format(addon.price)}`}
                onRemove={() => setAddons((prev) => prev.filter((item) => item.label !== addon.label))}
                className="h-9 rounded-full"
              />
            ))}
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
          <input
            aria-label="Custom add-on label"
            name="addonLabel"
            maxLength={60}
            autoComplete="off"
            placeholder="Custom add-on (e.g. Color grade)…"
            value={addonLabel}
            onChange={(event) => setAddonLabel(event.target.value)}
            className={`${fieldBox} mt-0 min-h-11 text-base`}
          />
          <input
            aria-label="Custom add-on price in rupees"
            name="addonPrice"
            inputMode="numeric"
            autoComplete="off"
            placeholder="₹ Price"
            value={addonPrice}
            onChange={(event) => setAddonPrice(event.target.value)}
            className={`${fieldBox} mt-0 min-h-11 text-base`}
          />
          <button
            type="button"
            onClick={() => addAddonItem(addonLabel, addonPrice)}
            className={`${plainButton} min-h-11 px-4 text-base`}
          >
            Add
          </button>
        </div>
      </div>

      {/* Monthly retainer bundles */}
      <div className="grid gap-3 border-t border-indigo-night/15 pt-5">
        <p className="font-display text-xl font-bold">Monthly bundles (optional)</p>
        {bundles.length > 0 && (
          <ul className="grid gap-2">
            {bundles.map((bundle, idx) => (
              <li
                key={`${bundle.title}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-night/15 bg-cream/70 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    {bundle.title} · {bundle.videosPerMonth} videos/mo · {rupees.format(bundle.price)}/mo
                  </p>
                  {bundle.description && <p className={`text-xs ${quiet}`}>{bundle.description}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setBundles((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-sm font-semibold underline underline-offset-4 transition-opacity hover:opacity-75"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            aria-label="Bundle title"
            name="bundleTitle"
            maxLength={60}
            autoComplete="off"
            placeholder="Title (e.g. Starter Pack)"
            value={bundleTitle}
            onChange={(event) => setBundleTitle(event.target.value)}
            className={`${fieldBox} mt-0 min-h-11 text-base`}
          />
          <input
            aria-label="Videos per month"
            name="bundleVideos"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Videos / mo"
            value={bundleVideos}
            onChange={(event) => setBundleVideos(event.target.value)}
            className={`${fieldBox} mt-0 min-h-11 text-base`}
          />
          <input
            aria-label="Monthly price in rupees"
            name="bundlePrice"
            inputMode="numeric"
            autoComplete="off"
            placeholder="₹ / month"
            value={bundlePrice}
            onChange={(event) => setBundlePrice(event.target.value)}
            className={`${fieldBox} mt-0 min-h-11 text-base`}
          />
        </div>
        <div className="flex gap-2">
          <input
            aria-label="Short bundle description"
            name="bundleDesc"
            maxLength={140}
            autoComplete="off"
            placeholder="Short note (optional, e.g. 4 Reels/month with captions)…"
            value={bundleDesc}
            onChange={(event) => setBundleDesc(event.target.value)}
            className={`${fieldBox} mt-0 min-h-11 flex-1 text-base`}
          />
          <button type="button" onClick={addBundleItem} className={`${plainButton} min-h-11 px-4 text-base`}>
            Add bundle
          </button>
        </div>
      </div>

      {/* Languages picker powered by Intl.DisplayNames */}
      <div className="grid gap-3 border-t border-indigo-night/15 pt-5">
        <div>
          <p className="font-display text-xl font-bold">Languages</p>
          <p className={`text-sm ${quiet}`}>Your first language is used when translating creator briefs.</p>
        </div>
        {languages.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {languages.map((lang, idx) => (
              <FilterChip
                key={lang}
                label={idx === 0 && languages.length > 1 ? `${lang} (Primary)` : lang}
                onRemove={() => removeLanguage(lang)}
                className="h-9 rounded-full"
              />
            ))}
          </div>
        )}
        <SelectField
          label="Add a language"
          name="addLanguage"
          value=""
          onChange={addLanguage}
          placeholder="Choose from all languages…"
          options={availableLanguages.map((lang) => [lang, lang])}
          className="sm:max-w-xs"
        />
      </div>

      {/* Software & tools */}
      <div className="grid gap-3 border-t border-indigo-night/15 pt-5">
        <p className="font-display text-xl font-bold">Software &amp; tools</p>
        <div className="flex flex-wrap gap-2">
          {POPULAR_SOFTWARE.map((tool) => {
            const active = software.some((item) => item.toLowerCase() === tool.toLowerCase());
            return (
              <button
                key={tool}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSoftware(tool)}
                className="min-h-9 rounded-full border border-indigo-night/30 bg-white px-3.5 text-sm font-semibold text-indigo-night transition-colors hover:bg-indigo-soft/60 aria-pressed:border-indigo-night aria-pressed:bg-indigo-night aria-pressed:text-cream"
              >
                {tool}
              </button>
            );
          })}
          {software
            .filter((item) => !POPULAR_SOFTWARE.some((pop) => pop.toLowerCase() === item.toLowerCase()))
            .map((custom) => (
              <FilterChip
                key={custom}
                label={custom}
                onRemove={() => toggleSoftware(custom)}
                className="h-9 rounded-full"
              />
            ))}
        </div>
        <div className="flex gap-2 sm:max-w-sm">
          <input
            aria-label="Add another editing tool"
            name="customSoftware"
            maxLength={40}
            autoComplete="off"
            placeholder="Add another tool…"
            value={customSoftware}
            onChange={(event) => setCustomSoftware(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addCustomSoftware();
              }
            }}
            className={`${fieldBox} mt-0 min-h-11 flex-1 text-base`}
          />
          <button
            type="button"
            onClick={addCustomSoftware}
            className={`${plainButton} min-h-11 px-4 text-base`}
          >
            Add
          </button>
        </div>
      </div>

      {/* Payments & availability */}
      <div className="grid gap-4 border-t border-indigo-night/15 pt-5">
        <label className="block sm:max-w-md">
          <span className="font-semibold">UPI ID</span>
          <span className={quiet}> (optional, for Direct UPI payments — e.g. name@upi)</span>
          <input
            name="upiId"
            autoComplete="off"
            spellCheck={false}
            placeholder="name@upi"
            value={upiId}
            onChange={(event) => setUpiId(event.target.value)}
            className={fieldBox}
          />
        </label>

        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            name="available"
            checked={available}
            onChange={(event) => setAvailable(event.target.checked)}
            className="size-5 accent-indigo-night"
          />
          <span className="font-semibold">Available for new work</span>
        </label>
      </div>

      {problem && (
        <Problem>
          <p>{problem}</p>
        </Problem>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={isSaving} className={mainButton}>
          <Icon name="check" />
          {isSaving ? 'Saving…' : 'Save profile'}
        </button>
        <button type="button" disabled={isSaving} onClick={onCancel} className={plainButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function ReelDetails({ analysis }: { analysis: ReelAnalysis | null }) {
  if (!analysis) return <p className={`py-3 ${quiet}`}>Not analysed yet</p>;
  return (
    <Details
      rows={[
        ['Niche', analysis.niche],
        ['Styles', analysis.styles.join(', ')],
        ['Pacing', analysis.pacing],
        ['Captions', analysis.captionStyle],
        ['Mood', analysis.mood],
        ['Summary', analysis.summary],
      ]}
    />
  );
}

export function MyReels({ identity }: Props) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [analysingId, setAnalysingId] = useState<string | null>(null);
  const reels = useApi<Reel[]>('/api/my/reels', identity, refreshKey);

  // Close the upload modal on Escape when not mid-upload.
  useEffect(() => {
    if (!showUploadModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isUploading) setShowUploadModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showUploadModal, isUploading]);

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file) return setProblem('Choose an MP4 video to upload.');
    if (file.size > 25 * 1024 * 1024) return setProblem('Video must be 25 MB or smaller.');

    setIsUploading(true);
    setProblem(null);
    setUploadNote(null);
    try {
      const mp4 = new Blob([file], { type: 'video/mp4' });
      await sendApi<Reel>(`/api/my/reels?title=${encodeURIComponent(title.trim())}`, identity, mp4);
      setTitle('');
      setFile(null);
      setShowUploadModal(false);
      setUploadNote('Edit uploaded. Analysis runs in the background — tap Refresh in a moment to see its tags.');
      setRefreshKey((n) => n + 1);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsUploading(false);
    }
  }

  async function retryAnalysis(reelId: string) {
    setAnalysingId(reelId);
    setProblem(null);
    try {
      await sendApi(`/api/my/reels/${encodeURIComponent(reelId)}/analyze`, identity, {});
      setUploadNote('Analysis started in the background — tap Refresh in a moment.');
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setAnalysingId(null);
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={pageTitle}>Edits</h1>
        <button
          type="button"
          onClick={() => {
            setProblem(null);
            setShowUploadModal(true);
          }}
          className={`${mainButton} min-h-11 px-5 text-base`}
        >
          + Add edit
        </button>
      </div>

      {uploadNote && (
        <p role="status" className="rounded-2xl border border-indigo-night/15 bg-indigo-soft px-4 py-3 font-semibold">
          {uploadNote}
        </p>
      )}

      {reels.status === 'loading' && <Message title="Loading your edits…" />}
      {reels.status === 'error' && <Message title="Your edits did not load" text={reels.message} />}
      {reels.status === 'ready' && reels.data.length === 0 && <Message title="No edits yet" />}
      {reels.status === 'ready' && reels.data.length > 0 && (
        <ul className="grid gap-5">
          {[...reels.data].reverse().map((reel) => (
            <li key={reel.id} className={`${card} grid gap-5 sm:grid-cols-[13rem_1fr] sm:gap-8`}>
              <video
                src={reel.videoUrl}
                poster={getPosterUrl(reel.videoUrl)}
                aria-label={reel.title}
                controls
                playsInline
                preload="metadata"
                className="mx-auto aspect-[9/16] w-full max-w-60 rounded-2xl bg-indigo-night"
              />
              <div>
                <h2 className="mb-2 text-3xl">{reel.title}</h2>
                <ReelDetails analysis={reel.analysis} />
                {!reel.analysis && (
                  <button
                    type="button"
                    disabled={analysingId === reel.id}
                    onClick={() => void retryAnalysis(reel.id)}
                    className={`${plainButton} mt-3`}
                  >
                    <Icon name="refresh" />
                    {analysingId === reel.id ? 'Starting…' : 'Run analysis'}
                  </button>
                )}
                <VerifyReelBox reel={reel} identity={identity} onVerified={() => setRefreshKey((n) => n + 1)} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {showUploadModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-edit-dialog-title"
          className="fixed inset-0 z-50 grid place-items-center p-4"
        >
          <button
            type="button"
            aria-label="Close upload dialog"
            tabIndex={-1}
            disabled={isUploading}
            onClick={() => setShowUploadModal(false)}
            className="fixed inset-0 cursor-default bg-indigo-night/50 backdrop-blur-xs"
          />
          <form
            onSubmit={(event) => void upload(event)}
            className={`${card} relative z-10 grid max-h-[90dvh] w-full max-w-lg gap-4 overflow-y-auto overscroll-contain shadow-xl`}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="add-edit-dialog-title" className="text-2xl">
                Add an edit
              </h2>
              <button
                type="button"
                aria-label="Close"
                disabled={isUploading}
                onClick={() => setShowUploadModal(false)}
                className="inline-flex size-10 items-center justify-center rounded-xl transition-colors hover:bg-indigo-soft/70"
              >
                <Icon name="close" className="size-5" />
              </button>
            </div>
            <label className="block">
              <span className="font-semibold">Title</span>
              <input
                name="reelTitle"
                required
                maxLength={100}
                autoComplete="off"
                placeholder="For example: Wedding highlights…"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className={fieldBox}
              />
            </label>
            <label className="block">
              <span className="font-semibold">Vertical MP4 video</span>
              <span className={quiet}> (up to 25 MB)</span>
              <input
                name="reelFile"
                type="file"
                accept="video/mp4,.mp4"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                className={`${fieldBox} py-2.5`}
              />
            </label>
            {problem && (
              <Problem>
                <p>{problem}</p>
              </Problem>
            )}
            <div className="flex flex-wrap gap-3 pt-1">
              <button type="submit" disabled={isUploading || !file || title.trim() === ''} className={mainButton}>
                <Icon name="upload" />
                {isUploading ? 'Uploading…' : 'Upload edit'}
              </button>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => setShowUploadModal(false)}
                className={plainButton}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function VerifyReelBox({
  reel,
  identity,
  onVerified,
}: {
  reel: Reel;
  identity: Identity;
  onVerified: () => void;
}) {
  const [proofType, setProofType] = useState<'raw_clip' | 'timeline'>('raw_clip');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!proofFile) return setProblem('Choose a short MP4 raw clip or timeline recording.');
    if (proofFile.size > 25 * 1024 * 1024) return setProblem('Proof clip must be 25 MB or smaller.');

    setIsVerifying(true);
    setProblem(null);
    try {
      const mp4 = new Blob([proofFile], { type: 'video/mp4' });
      await sendApi<Reel>(
        `/api/my/reels/${encodeURIComponent(reel.id)}/verify?proofType=${proofType}`,
        identity,
        mp4,
      );
      setProofFile(null);
      onVerified();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <div className="mt-4 border-t border-indigo-night/15 pt-4">
      {reel.verification?.status === 'verified' ? (
        <div role="status" className="grid gap-1">
          <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-marigold px-3 py-0.5 font-semibold text-indigo-night">
            <Icon name="check" className="size-5" />
            Verified work
          </p>
          <p className={quiet}>{reel.verification.note}</p>
        </div>
      ) : (
        <details>
          <summary className="inline-flex min-h-12 cursor-pointer items-center gap-2 font-semibold underline underline-offset-4 transition-opacity hover:opacity-75">
            {reel.verification?.status === 'unverified' ? 'Try verifying this edit again' : 'Verify this edit with a raw clip'}
          </summary>
          {reel.verification?.status === 'unverified' && (
            <p className={`mt-1 ${quiet}`}>Last check: {reel.verification.note}</p>
          )}
          <form onSubmit={(event) => void verify(event)} className="mt-3 grid gap-3">
            <p className={quiet}>
              Upload a short raw clip or a 5-second editing timeline recording. It is checked by AI and deleted right
              away — creators never see it.
            </p>
            <SelectField
              label="Proof type"
              name="proofType"
              value={proofType}
              onChange={(val) => setProofType((val || 'raw_clip') as 'raw_clip' | 'timeline')}
              placeholder="Choose proof type"
              options={[
                ['Raw unedited camera clip', 'raw_clip'],
                ['Editing timeline recording', 'timeline'],
              ]}
            />
            <label className="block">
              <span className="font-semibold">MP4 proof clip</span>
              <input
                name="proofFile"
                type="file"
                accept="video/mp4,.mp4"
                onChange={(event) => setProofFile(event.target.files?.[0] ?? null)}
                className={`${fieldBox} py-2.5`}
              />
            </label>
            {problem && (
              <Problem>
                <p>{problem}</p>
              </Problem>
            )}
            <div>
              <button type="submit" disabled={isVerifying || !proofFile} className={mainButton}>
                <Icon name="check" />
                {isVerifying ? 'Verifying…' : 'Verify work'}
              </button>
            </div>
          </form>
        </details>
      )}
    </div>
  );
}

export function Requests({ identity }: Props) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const requests = useApi<Brief[]>('/api/my/requests', identity, refreshKey);

  const selected =
    selectedId && requests.status === 'ready' ? requests.data.find((item) => item.id === selectedId) : undefined;

  if (selected) {
    return (
      <EditorRequest
        key={selected.id}
        identity={identity}
        request={selected}
        onBack={() => {
          setSelectedId(null);
          setRefreshKey((n) => n + 1);
        }}
        onUpdated={() => setRefreshKey((n) => n + 1)}
      />
    );
  }

  return (
    <div>
      {requests.status === 'loading' && <Message title="Loading your requests…" />}
      {requests.status === 'error' && <Message title="Your requests did not load" text={requests.message} />}
      {requests.status === 'ready' && requests.data.length === 0 && (
        <Message title="No requests yet" text="When a creator wants to hire you, their request will appear here." />
      )}
      {requests.status === 'ready' && requests.data.length > 0 && (
        <ul className="grid gap-3">
          {[...requests.data].reverse().map((brief) => (
            <li key={brief.id}>
              <button
                type="button"
                onClick={() => setSelectedId(brief.id)}
                className={`${card} flex w-full flex-col gap-2 text-left transition-colors hover:border-indigo-night/40 hover:bg-indigo-soft/20`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-2xl font-bold tabular-nums">{rupees.format(brief.offerPrice)}</span>
                  <StatusLabel status={brief.status} />
                </div>
                {brief.content.goal && <p className={`line-clamp-2 ${quiet}`}>{brief.content.goal}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-base">
                  <span className={quiet}>
                    {brief.revisions} {brief.revisions === 1 ? 'revision' : 'revisions'} · Due{' '}
                    {brief.content.deadline || 'not set'}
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
    </div>
  );
}
