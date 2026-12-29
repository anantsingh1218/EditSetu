import { rupees } from '../EditorDetails.tsx';

interface Props {
  label: string;
  name: string;
  value: number; // 0 means "Any budget"
  onChange: (value: number) => void;
  mode: 'min' | 'max';
  max?: number;
  step?: number;
}

// Clean range slider for budget filtering inside FilterPopover.
export function BudgetSlider({
  label,
  name,
  value,
  onChange,
  mode,
  max = 15000,
  step = 500,
}: Props) {
  const displayValue =
    value <= 0
      ? 'Any budget'
      : mode === 'min'
        ? `${rupees.format(value)}+`
        : `Up to ${rupees.format(value)}`;

  return (
    <div className="block">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={name} className="text-sm font-semibold text-indigo-night/80">
          {label}
        </label>
        <span className="text-sm font-bold tabular-nums text-indigo-night">{displayValue}</span>
      </div>
      <input
        id={name}
        type="range"
        name={name}
        min={0}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-indigo-soft accent-indigo-night"
      />
      <div className="mt-1 flex justify-between text-xs tabular-nums text-indigo-night/60">
        <span>Any</span>
        <span>{rupees.format(Math.round(max / 2))}</span>
        <span>{rupees.format(max)}+</span>
      </div>
    </div>
  );
}
