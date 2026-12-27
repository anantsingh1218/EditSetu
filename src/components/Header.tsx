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
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="font-display text-3xl leading-none font-bold">
          Edit<span className="text-marigold">Setu</span>
        </p>
        <div role="group" aria-label="Choose your role" className="grid grid-cols-2 rounded-full bg-indigo-raised p-1">
          {ROLES.map((option) => (
            <button
              key={option.role}
              type="button"
              aria-pressed={role === option.role}
              onClick={() => onRoleChange(option.role)}
              className="min-h-12 rounded-full px-5 font-semibold whitespace-nowrap aria-pressed:bg-cream aria-pressed:text-indigo-night"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
