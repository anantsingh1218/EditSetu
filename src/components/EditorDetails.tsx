import { Briefcase, Check, CheckCircle2, Clock, Film, Globe, MapPin, MessageCircle, Package, Share2, Sparkles, Star, Wrench } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Editor } from '../types.ts';
import { card, plainButton, quiet } from './parts.tsx';

// Shows prices the Indian way, for example ₹1,50,000.
export const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'E';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

// A list of labels and values, used by reel analysis.
export function Details({ rows }: { rows: [label: string, value: string][] }) {
  return (
    <dl className="divide-y divide-indigo-night/15">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[7.5rem_1fr] gap-4 py-3">
          <dt className={quiet}>{label}</dt>
          <dd className="min-w-0 break-words font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SampleLabel() {
  return (
    <span className="inline-block rounded-full bg-indigo-soft px-3 py-0.5 text-sm font-semibold whitespace-nowrap text-indigo-night">
      Sample profile
    </span>
  );
}

// Portfolio-style editor profile shared by both Creator view and Editor's own Profile tab.
export function EditorDetails({
  editor,
  action,
  isSelf = false,
}: {
  editor: Editor;
  action?: ReactNode;
  isSelf?: boolean;
}) {
  const [copiedLink, setCopiedLink] = useState(false);

  function copyProfileLink() {
    const shareUrl = `${window.location.origin}/?screen=editor&editor=${encodeURIComponent(editor.id)}`;
    void navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    });
  }

  const shortRate = editor.rateCard?.shortForm ?? editor.startingRate;
  const mediumRate = editor.rateCard?.mediumVideo ?? null;
  const longRate = editor.rateCard?.longForm ?? null;

  const tiers = [
    {
      label: 'Short-form',
      detail: 'Up to 60s · Reels & Shorts',
      amount: shortRate,
    },
    {
      label: 'Medium video',
      detail: '1–5 min · YouTube & Promos',
      amount: mediumRate,
    },
    {
      label: 'Long-form',
      detail: '5–15 min+ · Full videos',
      amount: longRate,
    },
  ];

  return (
    <div className="grid gap-4">
      {/* Header identity card */}
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className="grid size-15 shrink-0 place-items-center rounded-full bg-marigold font-display text-2xl font-bold text-indigo-night"
            >
              {getInitials(editor.name)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl leading-tight font-bold sm:text-3xl">{editor.name}</h2>
                {editor.isSample && <SampleLabel />}
              </div>
              <div className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-base ${quiet}`}>
                <span className="inline-flex items-center gap-1">
                  <MapPin aria-hidden="true" className="size-4 shrink-0" />
                  {editor.city}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                    editor.available
                      ? 'bg-marigold/35 text-indigo-night'
                      : 'bg-indigo-soft text-indigo-night/75'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 rounded-full ${editor.available ? 'bg-indigo-night' : 'bg-indigo-night/40'}`}
                  />
                  {editor.available ? 'Available for work' : 'Currently busy'}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyProfileLink}
              title="Copy shareable profile link"
              className={`${plainButton} min-h-11 px-3.5 text-sm`}
            >
              {copiedLink ? <Check aria-hidden="true" className="size-4" /> : <Share2 aria-hidden="true" className="size-4" />}
              {copiedLink ? 'Link copied' : 'Share'}
            </button>
            {action}
          </div>
        </div>

        {editor.bio ? (
          <p className="mt-4 break-words text-base leading-relaxed text-indigo-night/90">{editor.bio}</p>
        ) : (
          isSelf && (
            <p className={`mt-4 text-base italic ${quiet}`}>
              Add a short bio so creators immediately understand your editing style and strengths.
            </p>
          )
        )}

        {(editor.rating || editor.completedOrders || editor.responseTime) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-indigo-night/10 pt-3.5 text-sm font-semibold">
            {editor.rating && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Star aria-hidden="true" className="size-4 fill-marigold text-marigold" />
                {editor.rating.toFixed(1)}
                {editor.reviewCount ? <span className={`font-normal ${quiet}`}>({editor.reviewCount})</span> : null}
              </span>
            )}
            {editor.completedOrders !== undefined && editor.completedOrders > 0 && (
              <span className={`inline-flex items-center gap-1.5 tabular-nums ${quiet}`}>
                <Briefcase aria-hidden="true" className="size-4" />
                {editor.completedOrders} orders completed
              </span>
            )}
            {editor.responseTime && (
              <span className={`inline-flex items-center gap-1.5 ${quiet}`}>
                <MessageCircle aria-hidden="true" className="size-4" />
                Replies {editor.responseTime}
              </span>
            )}
          </div>
        )}
      </section>

      {/* Pricing by video length */}
      <section aria-label="Pricing by video length" className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <Film aria-hidden="true" className="size-5 text-indigo-night/75" />
            <h3 className="font-display text-xl font-bold">Pricing by video length</h3>
          </div>
          <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${quiet}`}>
            <Clock aria-hidden="true" className="size-4" />
            Typical delivery: {editor.turnaroundDays} {editor.turnaroundDays === 1 ? 'day' : 'days'}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {tiers.map((tier) => (
            <div
              key={tier.label}
              className="flex flex-col justify-between rounded-2xl border border-indigo-night/15 bg-cream/70 p-4"
            >
              <div>
                <p className="font-display text-lg font-bold text-indigo-night">{tier.label}</p>
                <p className={`mt-0.5 text-sm ${quiet}`}>{tier.detail}</p>
              </div>
              <p className="mt-3 font-display text-2xl font-bold tabular-nums text-indigo-night">
                {tier.amount ? (
                  rupees.format(tier.amount)
                ) : (
                  <span className={`font-sans text-base font-semibold ${quiet}`}>Custom quote</span>
                )}
              </p>
            </div>
          ))}
        </div>

        {editor.upiId && (
          <p className={`mt-3 inline-flex items-center gap-1.5 text-sm font-semibold ${quiet}`}>
            <CheckCircle2 aria-hidden="true" className="size-4 text-indigo-night" />
            Accepts Wallet &amp; Direct UPI
          </p>
        )}
      </section>

      {/* Quick Add-ons (Fiverr-style extras) */}
      {editor.addons && editor.addons.length > 0 && (
        <section aria-label="Quick add-ons" className={card}>
          <div className="flex items-center gap-2">
            <Sparkles aria-hidden="true" className="size-5 text-marigold" />
            <h3 className="font-display text-xl font-bold">Quick add-ons</h3>
          </div>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {editor.addons.map((addon) => (
              <li
                key={addon.label}
                className="flex items-center justify-between gap-3 rounded-xl border border-indigo-night/15 bg-cream/70 px-3.5 py-2.5"
              >
                <span className="min-w-0 break-words text-sm font-semibold text-indigo-night">{addon.label}</span>
                <span className="shrink-0 rounded-full bg-indigo-soft px-2.5 py-0.5 text-sm font-bold tabular-nums text-indigo-night">
                  +{rupees.format(addon.price)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Monthly Retainer Bundles */}
      {editor.bundles && editor.bundles.length > 0 && (
        <section aria-label="Monthly retainer bundles" className={card}>
          <div className="flex items-center gap-2">
            <Package aria-hidden="true" className="size-5 text-indigo-night/75" />
            <h3 className="font-display text-xl font-bold">Monthly bundles</h3>
          </div>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {editor.bundles.map((bundle) => (
              <li
                key={bundle.title}
                className="flex flex-col justify-between rounded-2xl border border-indigo-night/15 bg-cream/70 p-4"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-display text-lg font-bold text-indigo-night">{bundle.title}</p>
                    <span className="shrink-0 rounded-full bg-marigold/35 px-2.5 py-0.5 text-xs font-bold tabular-nums text-indigo-night">
                      {bundle.videosPerMonth} videos / mo
                    </span>
                  </div>
                  {bundle.description && <p className={`mt-1 text-sm ${quiet}`}>{bundle.description}</p>}
                </div>
                <p className="mt-3 font-display text-2xl font-bold tabular-nums text-indigo-night">
                  {rupees.format(bundle.price)}
                  <span className={`font-sans text-sm font-normal ${quiet}`}> / month</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Languages & Software */}
      <section aria-label="Languages and software" className={`${card} grid gap-5 sm:grid-cols-2`}>
        <div>
          <div className="flex items-center gap-2">
            <Globe aria-hidden="true" className="size-4.5 text-indigo-night/75" />
            <h3 className="font-display text-lg font-bold">Languages</h3>
          </div>
          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {editor.languages.map((lang, idx) => (
              <li
                key={lang}
                className={`rounded-full px-3 py-1 text-sm font-semibold ${
                  idx === 0
                    ? 'border border-indigo-night/35 bg-indigo-soft text-indigo-night'
                    : 'border border-indigo-night/20 bg-cream text-indigo-night'
                }`}
              >
                {lang}
                {idx === 0 && editor.languages.length > 1 ? ' · Primary' : ''}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="flex items-center gap-2">
            <Wrench aria-hidden="true" className="size-4.5 text-indigo-night/75" />
            <h3 className="font-display text-lg font-bold">Software &amp; tools</h3>
          </div>
          {editor.software.length > 0 ? (
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {editor.software.map((tool) => (
                <li
                  key={tool}
                  className="rounded-full border border-indigo-night/20 bg-cream px-3 py-1 text-sm font-semibold text-indigo-night"
                >
                  {tool}
                </li>
              ))}
            </ul>
          ) : (
            <p className={`mt-2.5 text-sm ${quiet}`}>
              {isSelf ? 'Add the editing tools you use (Premiere Pro, DaVinci, CapCut…).' : 'Not listed yet.'}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
