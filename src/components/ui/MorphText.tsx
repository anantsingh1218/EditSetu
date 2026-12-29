import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { useReducedMotion } from '@/useReducedMotion';

interface Props {
  words: string[];
  intervalMs?: number;
  className?: string;
}

// Smoothly flips through short phrases in the hero headline.
// Stays static on the first phrase when prefers-reduced-motion is enabled.
export function MorphText({ words, intervalMs = 3200, className }: Props) {
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reducedMotion || words.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs, reducedMotion, words.length]);

  const current = words[index] ?? words[0] ?? '';

  if (reducedMotion) {
    return (
      <span className={cn('inline-block underline decoration-marigold decoration-4 underline-offset-4', className)}>
        {words[0]}
      </span>
    );
  }

  return (
    <span className={cn('relative inline-flex overflow-hidden align-bottom', className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={current}
          initial={{ y: '45%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: '-45%', opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block underline decoration-marigold decoration-4 underline-offset-4"
        >
          {current}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
