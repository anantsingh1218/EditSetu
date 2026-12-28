import type { Role } from '../types.ts';

const ROLES: { role: Role; label: string }[] = [
  { role: 'creator', label: "I'm a creator" },
  { role: 'editor', label: "I'm an editor" },
];

interface Props {
  role: Role;
  onRoleChange: (role: Role) => void;
}

export function Header({ role, onRoleChange }: Props) {
  return (
    <header className="border-b border-cream/15">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2 sm:px-8 sm:py-4">
        <p className="font-display text-2xl leading-none sm:text-3xl font-bold">
          Edit<span className="text-marigold">Setu</span>
        </p>
        <div role="group" aria-label="Choose your role" className="grid grid-cols-2 rounded-full bg-indigo-raised p-1">
          {ROLES.map((option) => (
            <button
              key={option.role}
              type="button"
              aria-pressed={role === option.role}
              onClick={() => onRoleChange(option.role)}
              className="min-h-12 rounded-full px-2.5 text-base font-semibold sm:px-5 sm:text-lg whitespace-nowrap aria-pressed:bg-cream aria-pressed:text-indigo-night"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
