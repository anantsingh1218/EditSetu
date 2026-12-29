import { useEffect, useLayoutEffect, useRef } from 'react';
import type { FeedReel } from '../types.ts';
import { useReducedMotion } from '../useReducedMotion.ts';
import { ReelCard } from './ReelCard.tsx';

interface Props {
  reels: FeedReel[];
  activeIndex: number;
  onActiveChange: (reelId: string) => void;
  onOpenProfile: (reel: FeedReel) => void;
  onHire: (reel: FeedReel) => void;
  returning: boolean; // true when coming back from a profile or a brief
}

export function ReelFeed({ reels, activeIndex, onActiveChange, onOpenProfile, onHire, returning }: Props) {
  const reducedMotion = useReducedMotion();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const initialRef = useRef({ activeIndex, returning });

  // When the feed opens again, go straight back to the same reel.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current!;
    const { activeIndex: start, returning: focusProfile } = initialRef.current;
    scroller.scrollTop = start * scroller.clientHeight;
    if (focusProfile) {
      scroller.children[start]
        ?.querySelector<HTMLElement>('[data-open-profile]')
        ?.focus({ preventScroll: true });
    }
  }, []);

  // The reel that fills most of the feed is the active one.
  useEffect(() => {
    const scroller = scrollerRef.current!;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) onActiveChange(reels[[...scroller.children].indexOf(entry.target)].id);
        }
      },
      { root: scroller, threshold: 0.6 },
    );
    for (const child of scroller.children) observer.observe(child);
    return () => observer.disconnect();
  }, [reels, onActiveChange]);

  // Up and Down arrows change the reel. Space plays or pauses it.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const scroller = scrollerRef.current!;
      const target = {
        ArrowDown: activeIndex + 1,
        PageDown: activeIndex + 1,
        ArrowUp: activeIndex - 1,
        PageUp: activeIndex - 1,
        Home: 0,
        End: reels.length - 1,
      }[event.key];

      if (target !== undefined) {
        event.preventDefault();
        const top = Math.min(Math.max(target, 0), reels.length - 1) * scroller.clientHeight;
        scroller.scrollTo({ top, behavior: reducedMotion ? 'instant' : 'smooth' });
      } else if (
        event.key === ' ' &&
        (document.activeElement === document.body ||
          document.activeElement === scroller ||
          document.activeElement?.id === 'main-content')
      ) {
        // When a button has focus, Space already presses that button.
        event.preventDefault();
        scroller.children[activeIndex]?.querySelector('button')?.click();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, reducedMotion, reels.length]);

  return (
    <div
      ref={scrollerRef}
      className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]"
    >
      {reels.map((reel, index) => (
        <ReelCard
          key={reel.id}
          reel={reel}
          isActive={index === activeIndex}
          isNext={index === activeIndex + 1}
          onOpenProfile={() => onOpenProfile(reel)}
          onHire={() => onHire(reel)}
        />
      ))}
    </div>
  );
}
