import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon.tsx';

// The shared look of every page: buttons, boxes, cards and headings.
const button =
  'inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl px-6 text-center leading-tight font-semibold transition-colors disabled:cursor-not-allowed';
export const mainButton = `${button} bg-marigold text-indigo-night hover:bg-marigold/90 active:bg-marigold/80 disabled:bg-indigo-soft disabled:text-indigo-night/75`;
export const plainButton = `${button} border border-indigo-night/50 bg-white text-indigo-night hover:bg-indigo-soft/50 active:bg-indigo-soft`;
export const linkButton = 'inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4 transition-opacity hover:opacity-75';
export const fieldBox = 'mt-1 block min-h-13 w-full rounded-2xl border border-indigo-night/50 bg-white px-4 text-indigo-night';
export const card = 'rounded-2xl border border-indigo-night/15 bg-white p-5 sm:p-6';
export const quiet = 'text-indigo-night/75'; // less important text
export const pageTitle = 'text-4xl leading-[1.1] lg:text-5xl';

// The heading of a step. It takes focus, so screen readers announce each new step.
export function StepTitle({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1} className={`${pageTitle} outline-none`}>
      {children}
    </h1>
  );
}

export function BackButton({ onClick, children = 'Back' }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="mb-3 inline-flex min-h-12 items-center gap-2 pr-4 font-semibold">
      <Icon name="back" />
      {children}
    </button>
  );
}

// Explains a problem and what to do about it.
export function Problem({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="mt-5 flex gap-3 rounded-2xl border border-marigold bg-white p-4">
      <Icon name="alert" className="mt-0.5 size-6" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
