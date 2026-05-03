'use client';

import { TrendingUp, Clock, Ticket, Users } from 'lucide-react';
import { Badge, Btn } from '@/components/ui';
import { formatNumber } from '@/lib/utils';
import type { Deal } from '@/types';

interface DealCardProps {
  deal: Deal;
}

const STATUS_VARIANTS = {
  Ouvert: 'success',
  'Derniers tickets': 'warning',
  Fermé: 'danger',
  'En cours': 'accent',
} as const;

const DEAL_IMAGES: Record<string, string> = {
  '1': 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=600&q=80',
  '2': 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600&q=80',
  '3': 'https://images.unsplash.com/photo-1575517111839-3a3843ee7f5d?w=600&q=80',
};

export function DealCard({ deal }: DealCardProps) {
  const progress = Math.min(deal.raised, 100);
  const imageUrl = DEAL_IMAGES[deal.id] ?? 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=600&q=80';

  return (
    <div
      className="rounded-[var(--radius-lg)] overflow-hidden border border-[var(--color-border-default)] transition-all duration-300 hover:shadow-[var(--shadow-lg)] hover:-translate-y-1"
      style={{ background: 'var(--color-bg-elevated)' }}
    >
      {/* Image header */}
      <div className="relative h-40 overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center transition-transform duration-500 hover:scale-105"
          style={{ backgroundImage: `url(${imageUrl})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="absolute top-3 left-3 flex gap-2">
          <Badge variant={STATUS_VARIANTS[deal.status as keyof typeof STATUS_VARIANTS] ?? 'default'} size="sm">
            {deal.status}
          </Badge>
          <Badge variant="goldLight" size="sm">
            {deal.type}
          </Badge>
        </div>
        <div className="absolute bottom-3 left-3 right-3">
          <p className="text-white font-semibold text-sm leading-tight">{deal.title}</p>
          <p className="text-white/70 text-xs mt-0.5">{deal.promoteur}</p>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {/* Metrics grid */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="flex items-start gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--color-success)] mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs text-[var(--color-text-tertiary)]">IRR cible</p>
              <p className="text-sm font-bold text-[var(--color-success)]">{deal.irr}%</p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-base text-[var(--color-gold)] mt-0.5 flex-shrink-0">×</span>
            <div>
              <p className="text-xs text-[var(--color-text-tertiary)]">MOIC</p>
              <p className="text-sm font-bold text-[var(--color-text-primary)]">{deal.moic}x</p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Clock className="w-4 h-4 text-[var(--color-text-tertiary)] mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs text-[var(--color-text-tertiary)]">Durée</p>
              <p className="text-sm font-bold text-[var(--color-text-primary)]">{deal.duration} mois</p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Ticket className="w-4 h-4 text-[var(--color-text-tertiary)] mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs text-[var(--color-text-tertiary)]">Ticket min</p>
              <p className="text-sm font-bold text-[var(--color-text-primary)]">
                {formatNumber(deal.ticket)} €
              </p>
            </div>
          </div>
        </div>

        {/* Progress */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-1 text-xs text-[var(--color-text-tertiary)]">
              <Users className="w-3 h-3" />
              Levée de fonds
            </div>
            <span className="text-xs font-semibold text-[var(--color-text-primary)]">{progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-[var(--color-border-default)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${progress}%`,
                background:
                  progress >= 90
                    ? 'var(--color-warning)'
                    : 'var(--color-accent-primary)',
              }}
            />
          </div>
          <p className="text-xs text-[var(--color-text-tertiary)] mt-1">
            Objectif : {(deal.total / 1_000_000).toFixed(1)} M€
          </p>
        </div>

        <Btn variant="primary" size="sm" fullWidth>
          Voir l'opportunité
        </Btn>
      </div>
    </div>
  );
}
