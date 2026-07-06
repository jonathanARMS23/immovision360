'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Btn } from './Btn';

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';

export type EmptyStateIllustration =
  | 'search'
  | 'favorites'
  | 'deals'
  | 'portfolio'
  | 'documents'
  | 'default';

export interface EmptyStateAction {
  label: string;
  /** Rendered as a link when provided. */
  href?: string;
  /** Rendered as a button when provided (ignored if `href` is set). */
  onClick?: () => void;
  variant?: BtnVariant;
  icon?: ReactNode;
}

export interface EmptyStateProps {
  /** Inline SVG illustration variant — no external image (DesignSpecs §2.9). */
  illustration?: EmptyStateIllustration;
  title: string;
  description?: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  /** Compact spacing for use inside cards/panels. */
  size?: 'sm' | 'md';
  className?: string;
}

/* ─── Inline SVG illustrations ───────────────────────────────────────────
 * All use design-system tokens so they adapt to light/dark automatically.
 * `--color-accent-primary` (stroke) + `--color-gold` (highlight) +
 * `--color-surface-subtle` (fills). aria-hidden — decorative only.
 * ----------------------------------------------------------------------- */

function IllustrationFrame({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 140 120"
      fill="none"
      role="img"
      aria-hidden="true"
      data-testid="empty-state-illustration"
      className="w-32 h-28"
    >
      {children}
    </svg>
  );
}

function SearchIllustration() {
  return (
    <IllustrationFrame>
      <ellipse cx="70" cy="104" rx="46" ry="7" fill="var(--color-surface-subtle)" />
      <circle
        cx="60"
        cy="52"
        r="30"
        fill="var(--color-bg-elevated)"
        stroke="var(--color-accent-primary)"
        strokeWidth="3"
      />
      <circle cx="60" cy="52" r="20" fill="var(--color-surface-subtle)" />
      <line
        x1="82"
        y1="74"
        x2="102"
        y2="94"
        stroke="var(--color-accent-primary)"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M50 52h20M60 42v20"
        stroke="var(--color-gold)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </IllustrationFrame>
  );
}

function FavoritesIllustration() {
  return (
    <IllustrationFrame>
      <ellipse cx="70" cy="104" rx="46" ry="7" fill="var(--color-surface-subtle)" />
      <path
        d="M70 92S38 72 38 50a18 18 0 0 1 32-11 18 18 0 0 1 32 11c0 22-32 42-32 42Z"
        fill="var(--color-bg-elevated)"
        stroke="var(--color-accent-primary)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M70 80S50 66 50 51a10 10 0 0 1 20-3"
        stroke="var(--color-gold)"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
    </IllustrationFrame>
  );
}

function DealsIllustration() {
  return (
    <IllustrationFrame>
      <ellipse cx="70" cy="104" rx="46" ry="7" fill="var(--color-surface-subtle)" />
      <rect
        x="34"
        y="60"
        width="18"
        height="36"
        rx="3"
        fill="var(--color-surface-subtle)"
        stroke="var(--color-accent-primary)"
        strokeWidth="3"
      />
      <rect
        x="61"
        y="44"
        width="18"
        height="52"
        rx="3"
        fill="var(--color-surface-subtle)"
        stroke="var(--color-accent-primary)"
        strokeWidth="3"
      />
      <rect
        x="88"
        y="30"
        width="18"
        height="66"
        rx="3"
        fill="var(--color-surface-subtle)"
        stroke="var(--color-accent-primary)"
        strokeWidth="3"
      />
      <path
        d="M38 54l26-16 24 8 14-18"
        stroke="var(--color-gold)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="116" cy="28" r="4" fill="var(--color-gold)" />
    </IllustrationFrame>
  );
}

function PortfolioIllustration() {
  return (
    <IllustrationFrame>
      <ellipse cx="70" cy="104" rx="46" ry="7" fill="var(--color-surface-subtle)" />
      <circle
        cx="70"
        cy="54"
        r="30"
        fill="var(--color-bg-elevated)"
        stroke="var(--color-accent-primary)"
        strokeWidth="3"
      />
      <path
        d="M70 54V24a30 30 0 0 1 26 15Z"
        fill="var(--color-gold)"
        opacity="0.85"
      />
      <path
        d="M70 54l26 15a30 30 0 0 1-26 15Z"
        fill="var(--color-accent-primary)"
        opacity="0.18"
      />
      <circle cx="70" cy="54" r="10" fill="var(--color-bg-elevated)" stroke="var(--color-accent-primary)" strokeWidth="2.5" />
    </IllustrationFrame>
  );
}

function DocumentsIllustration() {
  return (
    <IllustrationFrame>
      <ellipse cx="70" cy="104" rx="46" ry="7" fill="var(--color-surface-subtle)" />
      <rect
        x="46"
        y="26"
        width="48"
        height="62"
        rx="5"
        fill="var(--color-bg-elevated)"
        stroke="var(--color-accent-primary)"
        strokeWidth="3"
      />
      <path
        d="M56 42h28M56 54h28M56 66h18"
        stroke="var(--color-surface-subtle)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="92" cy="78" r="4" fill="var(--color-gold)" />
    </IllustrationFrame>
  );
}

function DefaultIllustration() {
  return (
    <IllustrationFrame>
      <ellipse cx="70" cy="104" rx="46" ry="7" fill="var(--color-surface-subtle)" />
      <rect
        x="40"
        y="34"
        width="60"
        height="52"
        rx="8"
        fill="var(--color-bg-elevated)"
        stroke="var(--color-accent-primary)"
        strokeWidth="3"
      />
      <path
        d="M52 60h36"
        stroke="var(--color-surface-subtle)"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="70" cy="48" r="5" fill="var(--color-gold)" />
    </IllustrationFrame>
  );
}

const ILLUSTRATIONS: Record<EmptyStateIllustration, () => ReactNode> = {
  search: SearchIllustration,
  favorites: FavoritesIllustration,
  deals: DealsIllustration,
  portfolio: PortfolioIllustration,
  documents: DocumentsIllustration,
  default: DefaultIllustration,
};

function ActionButton({ action, variant }: { action: EmptyStateAction; variant: BtnVariant }) {
  const btnVariant = action.variant ?? variant;
  if (action.href) {
    return (
      <Link href={action.href}>
        <Btn variant={btnVariant} size="md" icon={action.icon}>
          {action.label}
        </Btn>
      </Link>
    );
  }
  return (
    <Btn variant={btnVariant} size="md" icon={action.icon} onClick={action.onClick}>
      {action.label}
    </Btn>
  );
}

export function EmptyState({
  illustration = 'default',
  title,
  description,
  action,
  secondaryAction,
  size = 'md',
  className,
}: EmptyStateProps) {
  const Illustration = ILLUSTRATIONS[illustration];

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        size === 'md' ? 'py-16 px-6' : 'py-10 px-4',
        className
      )}
    >
      <div className="mb-5 text-[var(--color-text-tertiary)]">
        <Illustration />
      </div>

      <h3
        className="text-lg font-semibold text-[var(--color-text-primary)]"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {title}
      </h3>

      {description && (
        <p className="mt-2 max-w-sm text-sm text-[var(--color-text-secondary)]">
          {description}
        </p>
      )}

      {(action || secondaryAction) && (
        <div className="mt-6 flex flex-col sm:flex-row items-center gap-3">
          {action && <ActionButton action={action} variant="primary" />}
          {secondaryAction && <ActionButton action={secondaryAction} variant="secondary" />}
        </div>
      )}
    </div>
  );
}
