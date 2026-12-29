import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Role } from '../types.ts';
import { useReducedMotion } from '../useReducedMotion.ts';
import { Icon, type IconName } from './Icon.tsx';
import { NotificationBell, type NotificationItem } from './ui/NotificationBell.tsx';

const ROLES: { role: Role; label: string }[] = [
  { role: 'creator', label: 'Creator' },
  { role: 'editor', label: 'Editor' },
];

export interface NavItem {
  label: string;
  icon: IconName;
  isCurrent: boolean;
  badge?: number;
  onOpen: () => void;
}

interface Props {
  role: Role;
  onRoleChange?: (role: Role) => void;
  userName?: string;
  onOpenAccount?: () => void;
  notifications?: NotificationItem[];
  onMarkNotificationsRead?: () => void;
  nav: NavItem[];
  screenKey: string; // changes with the screen, so that each one starts at its top
  children: ReactNode;
}

function getInitials(name?: string): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'U';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

// The frame around every screen. It fills exactly one screen, and only the middle scrolls.
export function Shell({
  role,
  onRoleChange,
  userName,
  onOpenAccount,
  notifications,
  onMarkNotificationsRead,
  nav,
  screenKey,
  children,
}: Props) {
  const initials = getInitials(userName);
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      {/* Soft warm aurora blobs behind the page canvas */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="ambient-orb absolute -top-28 -right-24 size-96 rounded-full bg-marigold/18 blur-3xl" />
        <div
          className="ambient-orb absolute top-1/3 -left-28 size-88 rounded-full bg-indigo-soft/90 blur-3xl"
          style={{ animationDelay: '-6s' }}
        />
        <div
          className="ambient-orb absolute -bottom-24 right-1/4 size-80 rounded-full bg-marigold/12 blur-3xl"
          style={{ animationDelay: '-11s' }}
        />
      </div>

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-2xl focus:bg-marigold focus:px-4 focus:py-3 focus:font-semibold focus:text-indigo-night"
      >
        Skip to content
      </a>
      <header className="border-b border-indigo-night/15 bg-cream/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-1 sm:gap-8 sm:px-8 lg:py-3">
          <Logo />
          <Navigation items={nav} layoutGroup="desktop-nav" className="hidden gap-1 lg:flex" itemLook="gap-2 px-4" />
          <div className="ml-auto flex items-center gap-2.5">
            {onRoleChange && <RoleSwitch role={role} onRoleChange={onRoleChange} />}
            {notifications && onMarkNotificationsRead && (
              <NotificationBell items={notifications} onMarkAllRead={onMarkNotificationsRead} />
            )}
            {onOpenAccount && (
              <button
                type="button"
                onClick={onOpenAccount}
                title={userName || 'Account'}
                aria-label={`Open account for ${userName || 'your profile'}`}
                className="grid size-11 shrink-0 place-items-center rounded-full bg-marigold font-display text-lg font-bold text-indigo-night shadow-xs transition-opacity hover:opacity-90"
              >
                {initials}
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" key={screenKey} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none">
        {children}
      </main>

      <Navigation
        items={nav}
        layoutGroup="mobile-nav"
        className={`grid ${nav.length === 2 ? 'grid-cols-2' : nav.length === 4 ? 'grid-cols-4' : 'grid-cols-3'} gap-1 border-t border-indigo-night/15 bg-white px-2 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] sm:px-8 lg:hidden`}
        itemLook="flex-col justify-center py-1 text-base leading-tight"
      />
    </div>
  );
}

// "Setu" means bridge, so a small bridge carries the second half of the name.
function Logo() {
  return (
    <p translate="no" className="font-display text-2xl leading-none font-bold sm:text-3xl">
      Edit
      <span className="relative inline-block">
        Setu
        <svg viewBox="0 0 60 8" aria-hidden="true" className="absolute inset-x-0 top-full -mt-1 w-full">
          <path d="M2 7Q30-3 58 7" fill="none" stroke="var(--color-marigold)" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </span>
    </p>
  );
}

function Navigation({
  items,
  layoutGroup,
  className,
  itemLook,
}: {
  items: NavItem[];
  layoutGroup: string;
  className: string;
  itemLook: string;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <nav aria-label="Main" className={className}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          aria-current={item.isCurrent ? 'page' : undefined}
          onClick={item.onOpen}
          className={cn(
            'relative flex min-h-12 items-center rounded-2xl font-semibold transition-colors hover:bg-indigo-soft/50',
            itemLook,
          )}
        >
          {item.isCurrent && (
            <motion.span
              layoutId={layoutGroup}
              transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
              aria-hidden="true"
              className="absolute inset-0 rounded-2xl bg-indigo-soft"
            />
          )}
          <span className="relative z-10 inline-flex items-center gap-2">
            <Icon name={item.icon} />
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-marigold px-1.5 text-xs leading-5 font-bold tabular-nums text-indigo-night">
                {item.badge > 9 ? '9+' : item.badge}
              </span>
            )}
          </span>
        </button>
      ))}
    </nav>
  );
}

// Looks small, but each half can be tapped over the full 48px height.
function RoleSwitch({ role, onRoleChange }: { role: Role; onRoleChange: (role: Role) => void }) {
  return (
    <div role="group" aria-label="Use EditSetu as" className="relative flex">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 inset-y-1 rounded-2xl border border-indigo-night/50 bg-white"
      />
      {ROLES.map((option) => (
        <button
          key={option.role}
          type="button"
          aria-pressed={role === option.role}
          onClick={() => onRoleChange(option.role)}
          className="group relative min-h-12 px-1.5 text-base font-semibold"
        >
          <span className="block rounded-xl px-2.5 py-0.5 transition-colors group-hover:bg-indigo-soft/60 group-aria-pressed:bg-indigo-soft">
            {option.label}
          </span>
        </button>
      ))}
    </div>
  );
}
