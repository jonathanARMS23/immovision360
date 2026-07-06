'use client';

import { BadgeCheck, Star, Home, Clock } from 'lucide-react';
import type { AgentInfo } from '@/types';

/**
 * Card agent enrichie affichée en sidebar de la fiche annonce (Epic B8).
 *
 * Affiche l'identité de l'agent + des métriques de confiance : badge « vérifié »,
 * note moyenne, nombre de ventes, délai de réponse moyen.
 *
 * Règle projet « aucune fausse donnée » : chaque métrique n'est rendue que si la
 * donnée réelle existe (note masquée si non notée, ventes masquées si 0, délai
 * masqué si inconnu). Aucun placeholder chiffré n'est inventé.
 *
 * Composant autonome pour limiter les conflits sur page.tsx (partagé B5/B6/B7).
 */

export interface AgentCardProps {
  agent?: AgentInfo | null;
}

/** Initiales à partir du nom complet (max 2 lettres). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '');
  return letters.join('') || '?';
}

/** Formate un délai de réponse (minutes) en libellé lisible. */
export function formatResponseTime(minutes: number): string {
  if (minutes < 60) return `~${Math.round(minutes)} min`;
  if (minutes < 60 * 24) {
    const hours = Math.round(minutes / 60);
    return `~${hours} h`;
  }
  const days = Math.round(minutes / (60 * 24));
  return `~${days} j`;
}

/** Formate une note /5 à une décimale, en français (virgule). */
function formatRating(rating: number): string {
  return rating.toFixed(1).replace('.', ',');
}

export function AgentCard({ agent }: AgentCardProps) {
  const name = agent?.name ?? 'Agent ImmoVision';
  const subtitle = agent?.agencyName ?? 'Agent certifié ImmoVision';
  const isVerified = agent?.isVerified ?? false;

  const hasRating = agent?.rating != null;
  const hasSales = (agent?.salesCount ?? 0) > 0;
  const hasResponse = agent?.avgResponseMinutes != null;
  const hasStats = hasRating || hasSales || hasResponse;

  return (
    <div
      data-testid="agent-card"
      className="pt-4 border-t border-[var(--color-border-default)]"
    >
      <div className="flex items-center gap-3">
        {agent?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={agent.avatarUrl}
            alt={name}
            className="w-10 h-10 rounded-full object-cover flex-shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-full bg-[var(--color-accent-primary)] flex items-center justify-center flex-shrink-0">
            <span className="text-white text-sm font-semibold">{initials(name)}</span>
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
              {name}
            </p>
            {isVerified && (
              <span
                data-testid="agent-verified-badge"
                title="Agent vérifié"
                className="inline-flex items-center flex-shrink-0"
              >
                <BadgeCheck
                  className="w-4 h-4"
                  style={{ color: 'var(--color-accent-primary)' }}
                  aria-label="Agent vérifié"
                />
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--color-text-tertiary)] truncate">{subtitle}</p>
        </div>
      </div>

      {hasStats && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {hasRating && (
            <div
              data-testid="agent-rating"
              className="flex flex-col items-center text-center p-2 rounded-[var(--radius-md)]"
              style={{ background: 'var(--color-surface-subtle)' }}
            >
              <div className="flex items-center gap-1">
                <Star className="w-3.5 h-3.5" style={{ color: 'var(--color-gold)', fill: 'var(--color-gold)' }} />
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {formatRating(agent!.rating!)}
                </span>
              </div>
              <span className="text-[10px] text-[var(--color-text-tertiary)] mt-0.5">
                {agent!.reviewCount} avis
              </span>
            </div>
          )}

          {hasSales && (
            <div
              data-testid="agent-sales"
              className="flex flex-col items-center text-center p-2 rounded-[var(--radius-md)]"
              style={{ background: 'var(--color-surface-subtle)' }}
            >
              <div className="flex items-center gap-1">
                <Home className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {agent!.salesCount}
                </span>
              </div>
              <span className="text-[10px] text-[var(--color-text-tertiary)] mt-0.5">
                {agent!.salesCount > 1 ? 'ventes' : 'vente'}
              </span>
            </div>
          )}

          {hasResponse && (
            <div
              data-testid="agent-response-time"
              className="flex flex-col items-center text-center p-2 rounded-[var(--radius-md)]"
              style={{ background: 'var(--color-surface-subtle)' }}
            >
              <div className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {formatResponseTime(agent!.avgResponseMinutes!)}
                </span>
              </div>
              <span className="text-[10px] text-[var(--color-text-tertiary)] mt-0.5">
                réponse
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
