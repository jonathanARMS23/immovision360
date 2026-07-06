'use client';

import { motion } from 'framer-motion';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

/**
 * App Router `template.tsx` — re-mounts on every navigation (unlike `layout`),
 * so it is the right place for a per-page enter animation.
 *
 * B12: fade + slide-up over 220ms. When the user prefers reduced motion we
 * render children untouched (no wrapper transform, no fade).
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const reducedMotion = usePrefersReducedMotion();

  if (reducedMotion) return <>{children}</>;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}
