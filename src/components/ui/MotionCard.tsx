import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useReducedMotion } from '@/useReducedMotion';

interface Props {
  index?: number;
  className?: string;
  children: ReactNode;
}

// Staggered entrance + gentle hover lift for Explore cards (disabled under reduced motion).
export function MotionCard({ index = 0, className, children }: Props) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return <article className={className}>{children}</article>;
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.2), ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -4 }}
      className={cn('will-change-transform', className)}
    >
      {children}
    </motion.article>
  );
}
