import { useEffect, useRef, type ReactNode } from 'react';

export const mainButton =
  'min-h-13 rounded-full bg-marigold px-6 font-semibold text-indigo-night disabled:cursor-not-allowed disabled:opacity-70';
export const plainButton = 'min-h-13 rounded-full border-2 border-cream/50 px-6 font-semibold';
export const fieldBox = 'mt-1 block min-h-13 w-full rounded-xl border-2 border-cream/50 bg-indigo-night px-4 scheme-dark';

// The heading of a step. It takes focus, so screen readers announce each new step.
export function StepTitle({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1} className="text-3xl leading-tight outline-none lg:text-4xl">
      {children}
    </h1>
  );
}

// Explains a problem and what to do about it.
export function Problem({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="mt-5 rounded-2xl border-2 border-marigold p-4">
      {children}
    </div>
  );
}
