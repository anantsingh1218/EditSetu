import { cn } from '@/lib/utils';
import { Icon } from '../Icon.tsx';

interface Props {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

// Consistent search input shared across Creator Explore and Editor Jobs.
export function SearchInput({ id, name, label, placeholder, value, onChange, className }: Props) {
  return (
    <div
      className={cn(
        'flex h-13 flex-1 items-center gap-2 rounded-2xl border border-indigo-night/30 bg-white px-3.5 shadow-sm transition-colors focus-within:border-indigo-night',
        className,
      )}
    >
      <Icon name="search" className="size-5 text-indigo-night/60" />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type="search"
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-full w-full min-w-0 bg-transparent text-base text-indigo-night outline-none placeholder:text-indigo-night/55 sm:text-lg"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl text-indigo-night/60 transition-colors hover:bg-indigo-soft/60 hover:text-indigo-night"
        >
          <Icon name="close" className="size-4" />
        </button>
      )}
    </div>
  );
}
