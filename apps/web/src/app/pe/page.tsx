'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard, TrendingUp, FileText, Settings,
  ArrowLeft, ChevronDown, ChevronUp, Building2,
  DollarSign, BarChart3, Users, Bell, CheckCircle2
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DealCard } from '@/components/deals/DealCard';
import { Badge, Btn, EmptyState } from '@/components/ui';
import { cn, formatNumber } from '@/lib/utils';
import {
  dealsApi,
  investmentsApi,
  kycApi,
  type PortfolioSummary,
  type PortfolioSnapshotPoint,
  type UpcomingEvent,
  type UpcomingEventType,
  type KycStatus,
  type KycDocType,
  type KycDocument,
} from '@/lib/api';
import { DEALS } from '@/lib/data';
import type { Deal, Investment } from '@/types';

type Period = '1M' | '6M' | '1A' | 'Tout';
type NavItem = 'overview' | 'investments' | 'deals' | 'docs' | 'settings';

interface NavEntry {
  id: NavItem;
  icon: LucideIcon;
  label: string;
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'overview', icon: LayoutDashboard, label: 'Vue d\'ensemble' },
  { id: 'investments', icon: TrendingUp, label: 'Investissements' },
  { id: 'deals', icon: BarChart3, label: 'Deal flow' },
  { id: 'docs', icon: FileText, label: 'Documents' },
  { id: 'settings', icon: Settings, label: 'Paramètres' },
];

function buildKpis(summary: PortfolioSummary | null) {
  const performancePositive = (summary?.performance ?? 0) >= 0;
  return [
    {
      label: 'NAV totale',
      value: summary ? `${formatNumber(summary.totalNav)} €` : '—',
      delta: summary ? `${performancePositive ? '+' : ''}${summary.performance.toFixed(1)}%` : '—',
      positive: performancePositive,
      icon: DollarSign,
      sub: 'Valorisation actuelle',
    },
    {
      label: 'IRR moyen',
      value: summary ? `${summary.totalIRR.toFixed(1)}%` : '—',
      delta: summary ? `${summary.nbDeals} deal${summary.nbDeals > 1 ? 's' : ''}` : '—',
      positive: (summary?.totalIRR ?? 0) >= 0,
      icon: TrendingUp,
      sub: 'Sur le portefeuille',
    },
    {
      label: 'Capital investi',
      value: summary ? `${formatNumber(summary.totalInvested)} €` : '—',
      delta: summary ? `${summary.activeDeals} deal${summary.activeDeals > 1 ? 's' : ''} actif${summary.activeDeals > 1 ? 's' : ''}` : '—',
      positive: true,
      icon: BarChart3,
      sub: 'Déployé',
    },
    {
      label: 'Distributions',
      value: summary ? `${formatNumber(summary.totalDistributed)} €` : '—',
      delta: '',
      positive: true,
      icon: DollarSign,
      sub: 'Perçues à ce jour',
    },
  ];
}

const EVENT_ICONS: Record<UpcomingEventType, { icon: LucideIcon; color: string }> = {
  SHAREHOLDERS_MEETING: { icon: Users, color: 'var(--color-accent-primary)' },
  CALL_OF_FUNDS: { icon: DollarSign, color: 'var(--color-warning)' },
  DISTRIBUTION: { icon: TrendingUp, color: 'var(--color-success)' },
  REPORT: { icon: FileText, color: 'var(--color-gold)' },
  CONSTRUCTION_UPDATE: { icon: Building2, color: 'var(--color-text-secondary)' },
  OTHER: { icon: Bell, color: 'var(--color-text-tertiary)' },
};

const KYC_DOC_TYPE_LABEL: Record<KycDocType, string> = {
  ID_CARD: "Carte d'identité",
  PASSPORT: 'Passeport',
  PROOF_ADDR: 'Justificatif de domicile',
  BANK_STMT: 'Relevé bancaire',
};

const KYC_STATUS_BADGE: Record<KycStatus, { label: string; variant: 'default' | 'warning' | 'success' | 'danger' }> = {
  NONE: { label: 'Non vérifié', variant: 'default' },
  PENDING: { label: 'En cours de vérification', variant: 'warning' },
  VERIFIED: { label: 'Vérifié', variant: 'success' },
  REJECTED: { label: 'Rejeté', variant: 'danger' },
};

const KYC_DOC_STATUS_BADGE: Record<KycDocument['status'], { label: string; variant: 'default' | 'warning' | 'success' | 'danger' }> = {
  PENDING: { label: 'En attente', variant: 'warning' },
  APPROVED: { label: 'Approuvé', variant: 'success' },
  REJECTED: { label: 'Rejeté', variant: 'danger' },
  EXPIRED: { label: 'Expiré', variant: 'default' },
};

export default function PEDashboard() {
  const [activeNav, setActiveNav] = useState<NavItem>('overview');
  const [period, setPeriod] = useState<Period>('1A');
  const [expandedInvestment, setExpandedInvestment] = useState<string | null>(null);
  const [deals, setDeals] = useState<Deal[]>(DEALS);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [history, setHistory] = useState<PortfolioSnapshotPoint[]>([]);
  const [events, setEvents] = useState<UpcomingEvent[]>([]);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [kycStatus, setKycStatus] = useState<KycStatus>('NONE');
  const [kycDocuments, setKycDocuments] = useState<KycDocument[]>([]);
  const [kycDocType, setKycDocType] = useState<KycDocType>('ID_CARD');
  const [kycFileUrl, setKycFileUrl] = useState('');
  const [kycSubmitting, setKycSubmitting] = useState(false);
  const [kycError, setKycError] = useState('');

  const fetchDeals = useCallback(() => {
    dealsApi.getAll().then(setDeals).catch(() => setDeals(DEALS));
  }, []);

  useEffect(() => {
    fetchDeals();
  }, [fetchDeals]);

  const refetchKyc = () =>
    kycApi
      .getStatus()
      .then((res) => {
        setKycStatus(res.kycStatus);
        setKycDocuments(res.documents);
      })
      .catch(() => {
        setKycStatus('NONE');
        setKycDocuments([]);
      });

  useEffect(() => {
    refetchKyc();
  }, []);

  const handleKycSubmit = async () => {
    if (kycFileUrl.trim() === '') return;
    setKycSubmitting(true);
    setKycError('');
    try {
      await kycApi.submitDocument({ type: kycDocType, fileUrl: kycFileUrl });
      await refetchKyc();
      setKycFileUrl('');
    } catch {
      setKycError("Une erreur est survenue lors de l'envoi du document.");
    } finally {
      setKycSubmitting(false);
    }
  };

  useEffect(() => {
    Promise.all([
      investmentsApi.getMy().catch(() => []),
      investmentsApi.getSummary().catch(() => null),
      investmentsApi.getHistory().catch(() => []),
      investmentsApi.getUpcomingEvents().catch(() => []),
    ])
      .then(([myInvestments, portfolioSummary, portfolioHistory, upcomingEvents]) => {
        setInvestments(myInvestments);
        setSummary(portfolioSummary);
        setHistory(portfolioHistory);
        setEvents(upcomingEvents);
      })
      .finally(() => setLoadingDashboard(false));
  }, []);

  const kpis = buildKpis(summary);

  // Répartition par type de bien — calculée depuis les investissements réels
  // (montant investi par type), pas des pourcentages fixes.
  const allocation = (() => {
    const byType = new Map<string, number>();
    investments.forEach((inv) => {
      byType.set(inv.type || 'Autre', (byType.get(inv.type || 'Autre') ?? 0) + inv.invested);
    });
    const total = Array.from(byType.values()).reduce((s, v) => s + v, 0);
    const colors = ['var(--color-accent-primary)', 'var(--color-gold)', 'var(--color-success)', 'var(--color-warning)'];
    return Array.from(byType.entries())
      .map(([label, amount], i) => ({
        label,
        pct: total > 0 ? Math.round((amount / total) * 100) : 0,
        color: colors[i % colors.length],
      }))
      .sort((a, b) => b.pct - a.pct);
  })();

  // Compute chart dimensions — l'historique s'accumule avec l'usage réel
  // (un snapshot par appel de portfolio-summary), donc peut être court/vide
  // au début d'une nouvelle plateforme : pas de données de remplacement.
  const chartW = 560;
  const chartH = 180;
  const chartPad = 32;
  const hasChartData = history.length >= 2;
  const values = hasChartData ? history.map((d) => d.totalNav) : [];
  const minV = hasChartData ? Math.min(...values) * 0.95 : 0;
  const maxV = hasChartData ? Math.max(...values) * 1.02 : 1;

  const toX = (i: number) => chartPad + (i / Math.max(history.length - 1, 1)) * (chartW - chartPad * 2);
  const toY = (v: number) => chartH - chartPad - ((v - minV) / (maxV - minV || 1)) * (chartH - chartPad * 2);

  const polyline = hasChartData ? history.map((d, i) => `${toX(i)},${toY(d.totalNav)}`).join(' ') : '';
  const areaPath = hasChartData
    ? `M ${toX(0)},${toY(history[0].totalNav)} ${history.map((d, i) => `L ${toX(i)},${toY(d.totalNav)}`).join(' ')} L ${toX(history.length - 1)},${chartH - chartPad} L ${toX(0)},${chartH - chartPad} Z`
    : '';
  const chartPerformanceLabel =
    hasChartData && history[0].totalInvested > 0
      ? `${history[history.length - 1].performance >= 0 ? '+' : ''}${history[history.length - 1].performance.toFixed(1)}%`
      : null;

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--color-bg-secondary)' }}>
      {/* Sidebar */}
      <aside
        className="w-60 flex-shrink-0 flex flex-col border-r border-[var(--color-border-default)] h-full overflow-y-auto"
        style={{ background: 'var(--color-bg-elevated)' }}
      >
        {/* Logo */}
        <div className="p-4 border-b border-[var(--color-border-default)]">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg bg-[var(--color-accent-primary)] flex items-center justify-center">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <span
              className="text-lg font-bold text-[var(--color-text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Immo<span style={{ color: 'var(--color-gold)' }}>Vision</span>
            </span>
          </div>
          <Badge variant="goldLight" size="sm">Private Equity</Badge>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              onClick={() => setActiveNav(id)}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[var(--radius-md)] text-sm font-medium transition-colors cursor-pointer text-left',
                activeNav === id
                  ? 'bg-[var(--color-accent-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]'
              )}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {label}
            </button>
          ))}
        </nav>

        {/* User card */}
        <div className="p-3 border-t border-[var(--color-border-default)]">
          <div className="flex items-center gap-2.5 p-2">
            <div className="w-9 h-9 rounded-full bg-[var(--color-accent-primary)] flex items-center justify-center flex-shrink-0">
              <span className="text-white text-sm font-semibold">JD</span>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">Jonathan Dupont</p>
              <p className="text-xs text-[var(--color-text-tertiary)] truncate">Investisseur qualifié</p>
            </div>
          </div>
          <Link href="/" className="mt-2 flex items-center gap-2 px-2 py-2 rounded-lg text-xs text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" />
            Retour à l’accueil
          </Link>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto">
        {/* Header */}
        <div
          className="sticky top-0 z-10 px-6 py-4 border-b border-[var(--color-border-default)] flex items-center justify-between"
          style={{ background: 'var(--color-bg-elevated)' }}
        >
          <div>
            <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
              {activeNav === 'overview' && 'Vue d\'ensemble'}
              {activeNav === 'investments' && 'Mes investissements'}
              {activeNav === 'deals' && 'Deal flow'}
              {activeNav === 'docs' && 'Documents'}
              {activeNav === 'settings' && 'Paramètres'}
            </h1>
            <p className="text-xs text-[var(--color-text-tertiary)]">
              Mis à jour le {new Date().toLocaleDateString('fr-FR')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Period selector */}
            {activeNav === 'overview' && (
              <div className="flex gap-1 border border-[var(--color-border-default)] rounded-[var(--radius-md)] p-0.5">
                {(['1M', '6M', '1A', 'Tout'] as Period[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={cn(
                      'px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer',
                      period === p
                        ? 'bg-[var(--color-accent-primary)] text-white'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
            <button className="w-9 h-9 rounded-lg border border-[var(--color-border-default)] flex items-center justify-center text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] transition-colors relative">
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[var(--color-danger)] rounded-full" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* KPIs */}
          {activeNav === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {kpis.map(({ label, value, delta, positive, icon: Icon, sub }, i) => (
                  <div
                    key={i}
                    className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border-default)]"
                    style={{ background: 'var(--color-bg-elevated)' }}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="w-9 h-9 rounded-lg bg-[var(--color-surface-subtle)] flex items-center justify-center">
                        <Icon className="w-5 h-5 text-[var(--color-text-secondary)]" />
                      </div>
                      {delta && (
                        <span
                          className={cn(
                            'text-xs font-medium px-1.5 py-0.5 rounded',
                            positive
                              ? 'text-[var(--color-success)] bg-emerald-50'
                              : 'text-[var(--color-danger)] bg-red-50'
                          )}
                        >
                          {delta}
                        </span>
                      )}
                    </div>
                    <p className="text-2xl font-bold text-[var(--color-text-primary)]">{value}</p>
                    <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">{sub}</p>
                    <p className="text-xs text-[var(--color-text-secondary)] mt-1">{label}</p>
                  </div>
                ))}
              </div>

              {/* Chart */}
              <div
                className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border-default)]"
                style={{ background: 'var(--color-bg-elevated)' }}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-[var(--color-text-primary)]">Évolution de la NAV</h3>
                  {chartPerformanceLabel && (
                    <Badge variant="goldLight" size="sm">{chartPerformanceLabel} depuis le premier relevé</Badge>
                  )}
                </div>
                {hasChartData ? (
                  <div className="overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      className="w-full"
                      style={{ minWidth: '320px', height: '180px' }}
                    >
                      <defs>
                        <linearGradient id="navGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--color-accent-primary)" stopOpacity="0.3" />
                          <stop offset="100%" stopColor="var(--color-accent-primary)" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      {/* Grid lines */}
                      {[0, 0.25, 0.5, 0.75, 1].map((t, i) => (
                        <line
                          key={i}
                          x1={chartPad}
                          y1={chartPad + t * (chartH - chartPad * 2)}
                          x2={chartW - chartPad}
                          y2={chartPad + t * (chartH - chartPad * 2)}
                          stroke="var(--color-border-default)"
                          strokeWidth={1}
                        />
                      ))}
                      {/* Area fill */}
                      <path d={areaPath} fill="url(#navGrad)" />
                      {/* Line */}
                      <polyline
                        points={polyline}
                        fill="none"
                        stroke="var(--color-accent-primary)"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {/* Points */}
                      {history.map((d, i) => (
                        <circle
                          key={d.id}
                          cx={toX(i)}
                          cy={toY(d.totalNav)}
                          r={3}
                          fill="var(--color-accent-primary)"
                          stroke="white"
                          strokeWidth={2}
                        />
                      ))}
                      {/* Date labels */}
                      {history.map((d, i) => (
                        <text
                          key={d.id}
                          x={toX(i)}
                          y={chartH - 6}
                          textAnchor="middle"
                          fontSize={9}
                          fill="var(--color-text-tertiary)"
                          style={{ fontFamily: 'Inter, sans-serif' }}
                        >
                          {new Date(d.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                        </text>
                      ))}
                    </svg>
                  </div>
                ) : (
                  <div className="h-[140px] flex flex-col items-center justify-center text-center gap-1">
                    <BarChart3 className="w-6 h-6 text-[var(--color-text-tertiary)]" />
                    <p className="text-sm text-[var(--color-text-secondary)]">
                      Historique en cours de constitution
                    </p>
                    <p className="text-xs text-[var(--color-text-tertiary)]">
                      Le graphe s&apos;affichera dès qu&apos;au moins 2 relevés de portefeuille seront disponibles.
                    </p>
                  </div>
                )}
              </div>

              {/* Timeline */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Events */}
                <div
                  className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border-default)]"
                  style={{ background: 'var(--color-bg-elevated)' }}
                >
                  <h3 className="font-semibold text-[var(--color-text-primary)] mb-4">
                    Prochains événements
                  </h3>
                  {events.length === 0 ? (
                    <p className="text-sm text-[var(--color-text-tertiary)]">
                      Aucun événement planifié pour l&apos;instant.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {events.map((event) => {
                        const { icon: Icon, color } = EVENT_ICONS[event.type] ?? EVENT_ICONS.OTHER;
                        return (
                          <div key={event.id} className="flex items-start gap-3">
                            <div
                              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                              style={{ background: `${color}20` }}
                            >
                              <Icon className="w-4 h-4" style={{ color }} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                                {event.title}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <p className="text-xs text-[var(--color-text-tertiary)]">
                                  {new Date(event.scheduledAt).toLocaleDateString('fr-FR')}
                                </p>
                                {event.amount != null && (
                                  <Badge variant="goldLight" size="sm">{formatNumber(event.amount)} €</Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Quick stats */}
                <div
                  className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border-default)]"
                  style={{ background: 'var(--color-bg-elevated)' }}
                >
                  <h3 className="font-semibold text-[var(--color-text-primary)] mb-4">
                    Répartition du portefeuille
                  </h3>
                  {allocation.length === 0 ? (
                    <p className="text-sm text-[var(--color-text-tertiary)]">
                      Aucun investissement actif pour l&apos;instant.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {allocation.map(({ label, pct, color }) => (
                        <div key={label}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm text-[var(--color-text-secondary)]">{label}</span>
                            <span className="text-sm font-semibold text-[var(--color-text-primary)]">{pct}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--color-border-default)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, background: color }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Investments table */}
          {(activeNav === 'overview' || activeNav === 'investments') && (
            <div
              className="rounded-[var(--radius-lg)] border border-[var(--color-border-default)] overflow-hidden"
              style={{ background: 'var(--color-bg-elevated)' }}
            >
              <div className="p-4 border-b border-[var(--color-border-default)]">
                <h3 className="font-semibold text-[var(--color-text-primary)]">Mes investissements</h3>
              </div>
              {!loadingDashboard && investments.length === 0 ? (
                <EmptyState
                  size="sm"
                  illustration="portfolio"
                  title="Votre portefeuille est vide"
                  description="Vous n’avez pas encore investi. Explorez les opportunités du deal flow pour constituer votre portefeuille."
                  action={{ label: 'Explorer les opportunités', onClick: () => setActiveNav('deals') }}
                />
              ) : (
              <div className="divide-y divide-[var(--color-border-default)]">
                {investments.map((inv) => (
                  <div key={inv.id}>
                    <div
                      className="flex items-center gap-4 p-4 cursor-pointer hover:bg-[var(--color-surface-subtle)] transition-colors"
                      onClick={() => setExpandedInvestment(expandedInvestment === inv.id ? null : inv.id)}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                          {inv.dealTitle}
                        </p>
                        <p className="text-xs text-[var(--color-text-tertiary)]">{inv.type} · {inv.date}</p>
                      </div>
                      <div className="hidden sm:flex items-center gap-6 flex-shrink-0">
                        <div className="text-right">
                          <p className="text-xs text-[var(--color-text-tertiary)]">Investi</p>
                          <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                            {formatNumber(inv.invested)} €
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-[var(--color-text-tertiary)]">Valeur actuelle</p>
                          <p className="text-sm font-semibold text-[var(--color-success)]">
                            {formatNumber(inv.currentValue)} €
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-[var(--color-text-tertiary)]">IRR</p>
                          <p className="text-sm font-bold text-[var(--color-accent-primary)]">{inv.irr}%</p>
                        </div>
                      </div>
                      <Badge
                        variant={inv.status === 'Actif' ? 'success' : inv.status === 'Distribué' ? 'accent' : 'default'}
                        size="sm"
                      >
                        {inv.status}
                      </Badge>
                      {expandedInvestment === inv.id ? (
                        <ChevronUp className="w-4 h-4 text-[var(--color-text-tertiary)] flex-shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--color-text-tertiary)] flex-shrink-0" />
                      )}
                    </div>

                    {/* Expanded row */}
                    {expandedInvestment === inv.id && (
                      <div
                        className="px-4 pb-4 pt-0 border-t border-[var(--color-border-default)] animate-drop-in"
                        style={{ background: 'var(--color-surface-subtle)' }}
                      >
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3">
                          <div>
                            <p className="text-xs text-[var(--color-text-tertiary)]">MOIC</p>
                            <p className="text-sm font-semibold text-[var(--color-text-primary)]">{inv.moic.toFixed(2)}x</p>
                          </div>
                          <div>
                            <p className="text-xs text-[var(--color-text-tertiary)]">Distributions reçues</p>
                            <p className="text-sm font-semibold text-[var(--color-success)]">{formatNumber(inv.distributions)} €</p>
                          </div>
                          <div>
                            <p className="text-xs text-[var(--color-text-tertiary)]">Plus-value latente</p>
                            <p className="text-sm font-semibold text-[var(--color-success)]">+{formatNumber(inv.currentValue - inv.invested)} €</p>
                          </div>
                          <div>
                            <p className="text-xs text-[var(--color-text-tertiary)]">Date d’entrée</p>
                            <p className="text-sm font-semibold text-[var(--color-text-primary)]">{inv.date}</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              )}
            </div>
          )}

          {/* Deal flow */}
          {(activeNav === 'overview' || activeNav === 'deals') && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-[var(--color-text-primary)]">Nouvelles opportunités</h3>
                <Badge variant="goldLight" size="sm">{deals.length} deals disponibles</Badge>
              </div>
              {deals.length === 0 ? (
                <div
                  className="rounded-[var(--radius-lg)] border border-[var(--color-border-default)]"
                  style={{ background: 'var(--color-bg-elevated)' }}
                >
                  <EmptyState
                    illustration="deals"
                    title="Aucun deal disponible"
                    description="Aucune opportunité n’est ouverte à la souscription pour le moment. De nouveaux deals sont ajoutés régulièrement — revenez bientôt."
                    action={{ label: 'Actualiser', onClick: fetchDeals }}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {deals.map((deal) => (
                    <DealCard key={deal.id} deal={deal} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Docs placeholder */}
          {activeNav === 'docs' && (
            <div className="py-16 text-center">
              <FileText className="w-12 h-12 mx-auto mb-3 text-[var(--color-text-tertiary)]" />
              <p className="font-semibold text-[var(--color-text-primary)] mb-1">Documents</p>
              <p className="text-sm text-[var(--color-text-secondary)]">Vos rapports, bulletins et contrats apparaîtront ici</p>
            </div>
          )}

          {/* Settings placeholder */}
          {activeNav === 'settings' && (
            <>
              <div
                className="rounded-[var(--radius-lg)] border border-[var(--color-border-default)] p-6"
                style={{ background: 'var(--color-bg-elevated)' }}
              >
                <h3 className="font-semibold text-[var(--color-text-primary)] mb-4">Paramètres du compte</h3>
                <div className="space-y-4">
                  {[
                    { label: 'Nom complet', value: 'Jonathan Dupont' },
                    { label: 'Email', value: 'jonathan@overlord.fund' },
                    { label: 'Profil investisseur', value: 'Qualifié (article L.411-2 CMF)' },
                    { label: 'Notifications', value: 'Activées' },
                  ].map(({ label, value }) => (
                    <div key={label} className="flex items-center justify-between py-3 border-b border-[var(--color-border-default)]">
                      <p className="text-sm text-[var(--color-text-secondary)]">{label}</p>
                      <p className="text-sm font-medium text-[var(--color-text-primary)]">{value}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4">
                  <Btn variant="primary" size="md">Sauvegarder</Btn>
                </div>
              </div>

              {/* KYC */}
              <div
                className="rounded-[var(--radius-lg)] border border-[var(--color-border-default)] p-6"
                style={{ background: 'var(--color-bg-elevated)' }}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-[var(--color-text-primary)]">Vérification d&apos;identité (KYC)</h3>
                  <Badge variant={KYC_STATUS_BADGE[kycStatus].variant} size="sm">
                    {KYC_STATUS_BADGE[kycStatus].label}
                  </Badge>
                </div>

                {/* Documents */}
                <div className="mb-6">
                  <p className="text-sm font-medium text-[var(--color-text-primary)] mb-2">Documents soumis</p>
                  {kycDocuments.length === 0 ? (
                    <p className="text-sm text-[var(--color-text-tertiary)]">
                      Aucun document soumis pour l&apos;instant.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {kycDocuments.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between py-2.5 px-3 rounded-lg border border-[var(--color-border-default)]"
                        >
                          <span className="text-sm text-[var(--color-text-secondary)]">
                            {KYC_DOC_TYPE_LABEL[doc.type]}
                          </span>
                          <Badge variant={KYC_DOC_STATUS_BADGE[doc.status].variant} size="sm">
                            {KYC_DOC_STATUS_BADGE[doc.status].label}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Submission form / verified confirmation */}
                {kycStatus === 'VERIFIED' ? (
                  <div className="flex items-center gap-2" style={{ color: 'var(--color-success)' }}>
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    <p className="text-sm font-medium">Votre identité a été vérifiée.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select
                        value={kycDocType}
                        onChange={(e) => setKycDocType(e.target.value as KycDocType)}
                        className="w-full px-4 py-2.5 rounded-lg text-sm outline-none transition-all"
                        style={{
                          background: 'var(--color-bg-secondary)',
                          border: '1.5px solid var(--color-border-default)',
                          color: 'var(--color-text-primary)',
                          fontFamily: 'var(--font-sans)',
                        }}
                      >
                        <option value="ID_CARD">Carte d&apos;identité</option>
                        <option value="PASSPORT">Passeport</option>
                        <option value="PROOF_ADDR">Justificatif de domicile</option>
                        <option value="BANK_STMT">Relevé bancaire</option>
                      </select>
                      <input
                        type="text"
                        value={kycFileUrl}
                        onChange={(e) => setKycFileUrl(e.target.value)}
                        placeholder="https://... (URL du document)"
                        className="w-full px-4 py-2.5 rounded-lg text-sm outline-none transition-all"
                        style={{
                          background: 'var(--color-bg-secondary)',
                          border: '1.5px solid var(--color-border-default)',
                          color: 'var(--color-text-primary)',
                          fontFamily: 'var(--font-sans)',
                        }}
                        onFocus={(e) => (e.target.style.borderColor = 'var(--color-accent-primary)')}
                        onBlur={(e) => (e.target.style.borderColor = 'var(--color-border-default)')}
                      />
                    </div>

                    {kycError && (
                      <p
                        className="text-sm px-3 py-2 rounded-lg"
                        style={{ background: 'rgba(139,31,31,0.08)', color: 'var(--color-danger)' }}
                      >
                        {kycError}
                      </p>
                    )}

                    <Btn
                      variant="primary"
                      size="md"
                      disabled={kycFileUrl.trim() === '' || kycSubmitting}
                      onClick={handleKycSubmit}
                    >
                      Soumettre le document
                    </Btn>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
