import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  options: [label: string, value: string][];
  className?: string;
}

// Labelled select with a custom chevron so dropdowns stay aligned across all browsers.
export function SelectField({ label, name, value, onChange, placeholder, options, className }: Props) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-sm font-semibold text-indigo-night/80">{label}</span>
      <div className="relative flex items-center">
        <select
          name={name}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            'h-11 w-full cursor-pointer appearance-none rounded-xl border px-3.5 pr-9 text-base font-medium text-indigo-night transition-colors hover:border-indigo-night/60 focus:border-indigo-night focus:outline-none',
            value ? 'border-indigo-night bg-indigo-soft/50' : 'border-indigo-night/30 bg-white',
          )}
        >
          <option value="">{placeholder}</option>
          {options.map(([optLabel, optValue]) => (
            <option key={optValue} value={optValue}>
              {optLabel}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3 size-4 text-indigo-night/70"
        />
      </div>
    </label>
  );
}
