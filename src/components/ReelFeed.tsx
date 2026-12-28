import { useEffect, useLayoutEffect, useRef } from 'react';
import type { FeedReel } from '../types.ts';
import { useReducedMotion } from '../useReducedMotion.ts';
import { ReelCard } from './ReelCard.tsx';

interface Props {
  reels: FeedReel[];
  activeIndex: number;
  onActiveChange: (index: number) => void;
  onOpenProfile: (editorId: string) => void;
  onHire: (editorId: string) => void;
  returning: boolean; // true when coming back from a profile or a brief
}

export function ReelFeed({ reels, activeIndex, onActiveChange, onOpenProfile, onHire, returning }: Props) {
  const reducedMotion = useReducedMotion();
  const scrollerRef = useRef<HTMLDivElement>(null);

  // When the feed opens again, go straight back to the same reel.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current!;
    scroller.scrollTop = activeIndex * scroller.clientHeight;
    if (returning) {
      scroller.children[activeIndex]
        ?.querySelector<HTMLElement>('[data-open-profile]')
        ?.focus({ preventScroll: true });
    }
    // Runs only once, when the feed appears.
  }, []);

  // The reel that fills most of the feed is the active one.
  useEffect(() => {
    const scroller = scrollerRef.current!;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) onActiveChange([...scroller.children].indexOf(entry.target));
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
      } else if (event.key === ' ' && document.activeElement === document.body) {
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
          onOpenProfile={() => onOpenProfile(reel.editorId)}
          onHire={() => onHire(reel.editorId)}
        />
      ))}
    </div>
  );
}
