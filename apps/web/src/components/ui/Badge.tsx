import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

type BadgeVariant =
  | 'default'
  | 'accent'
  | 'gold'
  | 'goldLight'
  | 'success'
  | 'danger'
  | 'warning'
  | 'teal';

type BadgeSize = 'sm' | 'md';

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  size?: BadgeSize;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  default:   'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)]',
  accent:    'bg-[var(--color-accent-primary)] text-white',
  gold:      'bg-[var(--color-gold)] text-white',
  goldLight: 'bg-[var(--color-gold-light)] text-[var(--color-gold)] border border-[var(--color-gold)]/30',
  success:   'bg-emerald-50 text-[var(--color-success)] border border-emerald-200',
  danger:    'bg-red-50 text-[var(--color-danger)] border border-red-200',
  warning:   'bg-amber-50 text-[var(--color-warning)] border border-amber-200',
  teal:      'bg-teal-50 text-teal-700 border border-teal-200',
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'text-xs px-2 py-0.5',
  md: 'text-sm px-2.5 py-1',
};

export function Badge({
  children,
  variant = 'default',
  size = 'sm',
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-medium rounded-full leading-none',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
    >
      {children}
    </span>
  );
}
