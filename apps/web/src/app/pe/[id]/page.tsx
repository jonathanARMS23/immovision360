'use client';

import { useState, useEffect, use } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft, TrendingUp, Clock, Ticket, FileText, Download,
} from 'lucide-react';
import { Badge, Btn } from '@/components/ui';
import { formatNumber } from '@/lib/utils';
import { dealsApi } from '@/lib/api';
import { useAppStore } from '@/store/app.store';
import { AuthModal } from '@/components/auth/AuthModal';
import { InvestModal } from '@/components/deals/InvestModal';
import type { Deal } from '@/types';

interface PageProps {
  params: Promise<{ id: string }>;
}

const STATUS_VARIANTS = {
  Ouvert: 'success',
  'Derniers tickets': 'warning',
  Fermé: 'danger',
  'En cours': 'accent',
} as const;

type TabId = 'overview' | 'documents' | 'qa';

const TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: "Vue d'ensemble" },
  { id: 'documents', label: 'Documents' },
  { id: 'qa', label: 'Q&A' },
];

const SUB_SCORES: { key: keyof Pick<Deal, 'locationScore' | 'valuationScore' | 'promoterScore' | 'marketRiskScore'>; label: string }[] = [
  { key: 'locationScore', label: 'Localisation' },
  { key: 'valuationScore', label: 'Potentiel de valorisation' },
  { key: 'promoterScore', label: 'Solidité promoteur' },
  { key: 'marketRiskScore', label: 'Risque marché' },
];

function DealDetailSkeleton() {
  return (
    <div className="animate-pulse" style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}>
      <div className="bg-[var(--color-border-default)]" style={{ height: '360px' }} />
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-4">
        <div className="h-4 bg-[var(--color-border-default)] rounded w-1/3" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 bg-[var(--color-border-default)] rounded" />
          ))}
        </div>
        <div className="h-48 bg-[var(--color-border-default)] rounded" />
      </div>
    </div>
  );
}

export default function DealDetailPage({ params }: PageProps) {
  const { id } = use(params);
  const [deal, setDeal] = useState<Deal | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [investOpen, setInvestOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const user = useAppStore((s) => s.user);

  const handleInvestClick = () => {
    // Cas non connecté : ouvrir la connexion plutôt que d'envoyer une requête vouée à un 401.
    const hasToken = typeof window !== 'undefined' && !!localStorage.getItem('iv_token');
    if (!user && !hasToken) {
      setAuthOpen(true);
      return;
    }
    setInvestOpen(true);
  };

  useEffect(() => {
    dealsApi
      .getById(id)
      .then((data) => {
        if (!data) {
          notFound();
          return;
        }
        setDeal(data);
      })
      .catch(() => notFound())
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <DealDetailSkeleton />;
  if (!deal) return <DealDetailSkeleton />;

  const progress = Math.min(deal.raised, 100);
  const imageUrl = deal.images?.[0] ?? 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200&q=80';

  const irr = deal.expectedIrr ?? deal.irr;
  const moic = deal.expectedMoic ?? deal.moic;
  const duration = deal.durationMonths ?? deal.duration;
  const ticketMin = deal.ticket ?? deal.minTicket;

  const subScores = SUB_SCORES.map(({ key, label }) => ({ label, value: deal[key] }))
    .filter((s): s is { label: string; value: number } => s.value != null);
  const hasSubScores = subScores.length > 0;
  const globalScore = deal.aiDealScore ?? deal.aiScore;

  return (
    <div style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}>
      {/* Hero */}
      <div className="relative" style={{ height: '360px' }}>
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${imageUrl})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />

        <div className="absolute top-4 left-4">
          <Link
            href="/pe"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/80 backdrop-blur-sm text-sm font-medium text-[var(--color-text-primary)] hover:bg-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour au deal flow
          </Link>
        </div>

        <div className="absolute bottom-6 left-4 right-4 max-w-5xl mx-auto lg:left-1/2 lg:right-auto lg:-translate-x-1/2 lg:w-full">
          <div className="flex gap-2 mb-2">
            <Badge variant={STATUS_VARIANTS[deal.status as keyof typeof STATUS_VARIANTS] ?? 'default'} size="sm">
              {deal.status}
            </Badge>
            <Badge variant="goldLight" size="sm">
              {deal.type}
            </Badge>
          </div>
          <h1
            className="text-white text-2xl lg:text-3xl font-bold leading-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {deal.title}
          </h1>
          <p className="text-white/70 text-sm mt-1">{deal.promoteur}</p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-8">
        {/* Levée de fonds */}
        <div
          className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border-default)] mb-6"
          style={{ background: 'var(--color-bg-elevated)' }}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm text-[var(--color-text-secondary)]">Levée de fonds</span>
            <span className="text-sm font-semibold text-[var(--color-text-primary)]">{progress}%</span>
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
          <p className="text-xs text-[var(--color-text-tertiary)] mt-1.5">
            {formatNumber(deal.raisedAmount ?? 0)} € / {formatNumber(deal.targetAmount ?? deal.total)} €
          </p>
        </div>

        {/* Métriques clés */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)]" style={{ background: 'var(--color-bg-elevated)' }}>
            <div className="flex items-center gap-1.5 mb-1">
              <TrendingUp className="w-4 h-4 text-[var(--color-success)]" />
              <span className="text-xs text-[var(--color-text-tertiary)]">IRR cible</span>
            </div>
            <p className="text-sm font-bold text-[var(--color-success)]">{irr}%</p>
          </div>
          <div className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)]" style={{ background: 'var(--color-bg-elevated)' }}>
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-base text-[var(--color-gold)]">×</span>
              <span className="text-xs text-[var(--color-text-tertiary)]">MOIC</span>
            </div>
            <p className="text-sm font-bold text-[var(--color-text-primary)]">{moic}x</p>
          </div>
          <div className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)]" style={{ background: 'var(--color-bg-elevated)' }}>
            <div className="flex items-center gap-1.5 mb-1">
              <Clock className="w-4 h-4 text-[var(--color-text-tertiary)]" />
              <span className="text-xs text-[var(--color-text-tertiary)]">Durée</span>
            </div>
            <p className="text-sm font-bold text-[var(--color-text-primary)]">{duration} mois</p>
          </div>
          <div className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)]" style={{ background: 'var(--color-bg-elevated)' }}>
            <div className="flex items-center gap-1.5 mb-1">
              <Ticket className="w-4 h-4 text-[var(--color-text-tertiary)]" />
              <span className="text-xs text-[var(--color-text-tertiary)]">Ticket min</span>
            </div>
            <p className="text-sm font-bold text-[var(--color-text-primary)]">{formatNumber(ticketMin ?? 0)} €</p>
          </div>
          {deal.maxTicket != null && (
            <div className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)]" style={{ background: 'var(--color-bg-elevated)' }}>
              <div className="flex items-center gap-1.5 mb-1">
                <Ticket className="w-4 h-4 text-[var(--color-text-tertiary)]" />
                <span className="text-xs text-[var(--color-text-tertiary)]">Ticket max</span>
              </div>
              <p className="text-sm font-bold text-[var(--color-text-primary)]">{formatNumber(deal.maxTicket)} €</p>
            </div>
          )}
        </div>

        {/* Score IA */}
        {(hasSubScores || globalScore != null) && (
          <div
            className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border-default)] mb-6"
            style={{ background: 'var(--color-bg-elevated)' }}
          >
            <h3 className="font-semibold text-[var(--color-text-primary)] mb-4">Score IA</h3>
            {hasSubScores ? (
              <div className="space-y-3">
                {subScores.map(({ label, value }) => (
                  <div key={label}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm text-[var(--color-text-secondary)]">{label}</span>
                      <span className="text-sm font-semibold text-[var(--color-text-primary)]">{value}/5</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--color-border-default)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(value / 5) * 100}%`, background: 'var(--color-gold)' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <span className="text-sm text-[var(--color-text-secondary)]">Score IA global</span>
                <span className="text-lg font-bold" style={{ color: 'var(--color-gold)' }}>{globalScore}/5</span>
              </div>
            )}
          </div>
        )}

        {/* Onglets */}
        <div className="mb-4 flex gap-2 border-b border-[var(--color-border-default)]">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
                activeTab === tab.id
                  ? 'border-[var(--color-accent-primary)] text-[var(--color-accent-primary)]'
                  : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mb-8">
          {activeTab === 'overview' && (
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              {deal.description ?? 'Aucune description disponible.'}
            </p>
          )}

          {activeTab === 'documents' && (
            <div>
              {!deal.documents || deal.documents.length === 0 ? (
                <p className="text-sm text-[var(--color-text-tertiary)]">Aucun document disponible.</p>
              ) : (
                <div className="space-y-2">
                  {deal.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between p-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)]"
                      style={{ background: 'var(--color-bg-elevated)' }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-[var(--color-text-tertiary)] flex-shrink-0" />
                        <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">{doc.name}</span>
                        <Badge variant="default" size="sm">{doc.type}</Badge>
                      </div>
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-sm font-medium text-[var(--color-accent-primary)] hover:text-[var(--color-accent-hover)] transition-colors flex-shrink-0 ml-3"
                      >
                        <Download className="w-4 h-4" />
                        Télécharger
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'qa' && (
            <div className="py-16 text-center text-sm text-[var(--color-text-tertiary)]">
              Fonctionnalité à venir
            </div>
          )}
        </div>

        {/* CTA Investir */}
        <Btn variant="primary" fullWidth size="lg" onClick={handleInvestClick}>
          Investir
        </Btn>
      </div>

      <InvestModal
        open={investOpen}
        onClose={() => setInvestOpen(false)}
        dealId={deal.id}
        dealTitle={deal.title}
        minTicket={ticketMin ?? undefined}
        maxTicket={deal.maxTicket}
      />

      {authOpen && (
        <AuthModal
          defaultTab="login"
          onClose={() => setAuthOpen(false)}
        />
      )}
    </div>
  );
}
