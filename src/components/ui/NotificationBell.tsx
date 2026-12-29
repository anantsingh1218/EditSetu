import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Briefcase, CheckCheck, Wallet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/useReducedMotion';
import { quiet } from '../parts.tsx';

export interface NotificationItem {
  id: string;
  kind: 'request' | 'payment';
  title: string;
  subtitle: string;
  unread: boolean;
  onOpen: () => void;
}

interface Props {
  items: NotificationItem[];
  onMarkAllRead: () => void;
}

// Header notification bell with animated popover for new requests, applications, and messages.
export function NotificationBell({ items, onMarkAllRead }: Props) {
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const unreadCount = items.filter((item) => item.unread).length;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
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
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} new)` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative grid size-11 shrink-0 place-items-center rounded-full border transition-colors ${
          open || unreadCount > 0
            ? 'border-indigo-night/40 bg-indigo-soft text-indigo-night'
            : 'border-indigo-night/25 bg-white text-indigo-night hover:bg-indigo-soft/60'
        }`}
      >
        <Bell aria-hidden="true" className="size-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 inline-flex min-w-5 items-center justify-center rounded-full bg-marigold px-1 text-xs leading-5 font-bold tabular-nums text-indigo-night shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Notifications"
            initial={reducedMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute top-full right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-indigo-night/20 bg-white shadow-xl sm:w-96"
          >
            <div className="flex items-center justify-between gap-2 border-b border-indigo-night/15 px-4 py-3">
              <h2 className="font-display text-lg font-bold">Notifications</h2>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-night underline underline-offset-4 transition-opacity hover:opacity-75"
                >
                  <CheckCheck aria-hidden="true" className="size-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <p className={`px-4 py-6 text-center text-sm ${quiet}`}>
                You are all caught up. New requests and payment updates will appear here.
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-indigo-night/10 overflow-y-auto">
                {items.map((item) => {
                  const IconComp = item.kind === 'payment' ? Wallet : Briefcase;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          item.onOpen();
                        }}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-indigo-soft/40 ${
                          item.unread ? 'bg-indigo-soft/25' : ''
                        }`}
                      >
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-marigold/30 text-indigo-night">
                          <IconComp aria-hidden="true" className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-bold text-indigo-night">{item.title}</p>
                            {item.unread && (
                              <span
                                aria-label="Unread"
                                className="size-2 shrink-0 rounded-full bg-marigold"
                              />
                            )}
                          </div>
                          <p className={`mt-0.5 line-clamp-2 text-xs ${quiet}`}>{item.subtitle}</p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
