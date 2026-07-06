'use client';

import { Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { parsedToChips, type FilterChipKey } from '@/lib/nlp-search';
import type { ParsedSearchQuery } from '@/types';

interface DetectedFilterChipsProps {
  parsed: ParsedSearchQuery | null;
  /** Retrait d'un filtre. `value` n'est fourni que pour les équipements. */
  onRemove: (key: FilterChipKey, value?: string) => void;
  className?: string;
  /** Style clair pour fond sombre (hero). Défaut : false (fond clair). */
  onDark?: boolean;
}

/**
 * Affiche le badge « Recherche IA activée » et les chips des filtres détectés
 * par le parseur NLP (B2). Chaque chip structuré est retirable individuellement.
 * Ne rend rien tant qu'aucune requête n'a été parsée.
 */
export function DetectedFilterChips({
  parsed,
  onRemove,
  className,
  onDark = false,
}: DetectedFilterChipsProps) {
  if (!parsed) return null;

  const chips = parsedToChips(parsed);

  return (
    <div
      data-testid="detected-filters"
      className={cn('flex flex-wrap items-center gap-2', className)}
    >
      <span
        data-testid="ai-search-badge"
        className={cn(
          'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold',
          onDark
            ? 'bg-white/15 text-white border border-white/25'
            : 'bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)] border border-[var(--color-accent-primary)]/20'
        )}
      >
        <Sparkles className="w-3.5 h-3.5" />
        Recherche IA activée
      </span>

      {chips.map((chip) => (
        <span
          key={`${chip.key}-${chip.value ?? ''}`}
          data-testid={`chip-${chip.key}${chip.value ? `-${chip.value}` : ''}`}
          className={cn(
            'inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full text-xs font-medium',
            onDark
              ? 'bg-white/90 text-[var(--color-text-primary)]'
              : 'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)]'
          )}
        >
          {chip.label}
          <button
            type="button"
            onClick={() => onRemove(chip.key, chip.value)}
            aria-label={`Retirer le filtre ${chip.label}`}
            className={cn(
              'inline-flex items-center justify-center w-4 h-4 rounded-full transition-colors cursor-pointer',
              onDark
                ? 'hover:bg-black/10 text-[var(--color-text-tertiary)]'
                : 'hover:bg-[var(--color-border-default)] text-[var(--color-text-tertiary)]'
            )}
          >
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
    </div>
  );
}
