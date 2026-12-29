import { SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { mainButton } from '../parts.tsx';

// Removable pill showing an active filter right next to the Filters button.
export function FilterChip({
  label,
  onRemove,
  className,
}: {
  label: string;
  onRemove: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className={cn(
        'inline-flex h-10 items-center gap-1.5 rounded-xl border border-indigo-night/30 bg-indigo-soft/70 px-3 text-sm font-semibold text-indigo-night transition-colors hover:bg-indigo-soft',
        className,
      )}
    >
      <span>{label}</span>
      <X aria-hidden="true" className="size-3.5 shrink-0" />
    </button>
  );
}

interface Props {
  activeCount: number;
  onReset: () => void;
  children: ReactNode;
  align?: 'left' | 'right';
  buttonClassName?: string;
}

// Organised Filters button + floating panel so screens avoid rows of scattered dropdowns.
export function FilterPopover({
  activeCount,
  onReset,
  children,
  align = 'right',
  buttonClassName,
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside or pressing Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex h-13 shrink-0 items-center justify-center gap-2 rounded-2xl border px-4 text-base font-semibold text-indigo-night transition-colors hover:bg-indigo-soft/50',
          activeCount > 0 || open
            ? 'border-indigo-night bg-indigo-soft'
            : 'border-indigo-night/40 bg-white',
          buttonClassName,
        )}
      >
        <SlidersHorizontal aria-hidden="true" className="size-4.5 shrink-0" />
        <span>Filters</span>
        {activeCount > 0 && (
          <span className="inline-flex size-5 items-center justify-center rounded-full bg-marigold text-xs font-bold tabular-nums text-indigo-night">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Filter options"
          className={cn(
            'absolute top-full z-30 mt-2 w-72 rounded-2xl border border-indigo-night/20 bg-white p-4 text-left shadow-xl sm:w-80',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-indigo-night">Filters</h2>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onReset}
                className="text-sm font-semibold text-indigo-night underline underline-offset-4 transition-opacity hover:opacity-75"
              >
                Reset all
              </button>
            )}
          </div>

          <div className="grid gap-3.5">{children}</div>

          <div className="mt-4 pt-3 border-t border-indigo-night/10">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className={`${mainButton} min-h-10 w-full rounded-xl px-4 text-base`}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
