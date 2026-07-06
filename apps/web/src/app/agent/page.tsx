'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Eye, FileText, CheckCircle2, Users, TrendingUp } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { EmptyState } from '@/components/ui';
import { cn } from '@/lib/utils';
import { useAgentGuard } from '@/hooks/useAgentGuard';
import {
  agentApi,
  type AgentLead,
  type AgentLeadsStats,
  type AgentListing,
  type AgentListingStatus,
  type LeadSource,
  type LeadStatus,
} from '@/lib/api';

const LEAD_STATUS_META: Record<LeadStatus, { label: string; className: string }> = {
  NEW: { label: 'Nouveau', className: 'bg-[var(--color-gold)]/15 text-[var(--color-gold)]' },
  CONTACTED: { label: 'Contacté', className: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  CONVERTED: { label: 'Converti', className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  CLOSED: { label: 'Clôturé', className: 'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]' },
};

const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  CONTACT: 'Contact',
  OFFER: 'Offre',
  ESTIMATE: 'Estimation',
};

const STATUS_META: Record<AgentListingStatus, { label: string; className: string }> = {
  DRAFT: { label: 'Brouillon', className: 'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]' },
  ACTIVE: { label: 'Active', className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  UNDER_OFFER: { label: 'Sous offre', className: 'bg-[var(--color-gold)]/15 text-[var(--color-gold)]' },
  SOLD: { label: 'Vendu', className: 'bg-[var(--color-accent-primary)]/15 text-[var(--color-accent-primary)]' },
  RENTED: { label: 'Loué', className: 'bg-[var(--color-accent-primary)]/15 text-[var(--color-accent-primary)]' },
};

function formatPrice(listing: AgentListing): string {
  if (listing.type === 'Location') return `${listing.price.toLocaleString('fr-FR')} €/mois`;
  if (listing.price >= 1_000_000) return `${(listing.price / 1_000_000).toFixed(2)} M€`;
  return `${Math.round(listing.price / 1000)} k€`;
}

function formatDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR');
}

function StatusBadge({ status }: { status: AgentListingStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.DRAFT;
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium', meta.className)}>
      {meta.label}
    </span>
  );
}

function KpiCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <div
      className="rounded-[var(--radius-lg)] border border-[var(--color-border-default)] p-4"
      style={{ background: 'var(--color-bg-elevated)' }}
    >
      <div className="flex items-center gap-2 text-[var(--color-text-tertiary)]">
        {icon}
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-bold text-[var(--color-text-primary)]">{value}</p>
    </div>
  );
}

export default function AgentDashboardPage() {
  // Garde de rôle partagée (redirection gérée dans le hook, état dérivé).
  const guard = useAgentGuard('/');
  const [listings, setListings] = useState<AgentListing[]>([]);
  const [loaded, setLoaded] = useState(false);

  // Chargement des annonces une fois autorisé. Aucun setState synchrone dans
  // l'effet : `loading` est dérivé de `loaded`, tout setState est dans les
  // callbacks asynchrones.
  useEffect(() => {
    if (guard !== 'authorized') return;
    let active = true;
    agentApi
      .getMyListings()
      .then((ls) => {
        if (active) {
          setListings(ls);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) {
          setListings([]);
          setLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [guard]);

  const loading = !loaded;

  // Leads reçus + agrégats KPI (#21). Même schéma dérivé que les annonces :
  // aucun setState synchrone dans l'effet.
  const [leads, setLeads] = useState<AgentLead[]>([]);
  const [leadsStats, setLeadsStats] = useState<AgentLeadsStats | null>(null);
  const [leadsLoaded, setLeadsLoaded] = useState(false);

  useEffect(() => {
    if (guard !== 'authorized') return;
    let active = true;
    agentApi
      .getLeads()
      .then((res) => {
        if (!active) return;
        setLeads(res.data);
        setLeadsStats(res.stats);
        setLeadsLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setLeads([]);
        setLeadsStats(null);
        setLeadsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [guard]);

  const leadsLoading = !leadsLoaded;

  const kpis = useMemo(() => {
    const active = listings.filter((l) => l.status === 'ACTIVE').length;
    const drafts = listings.filter((l) => l.status === 'DRAFT').length;
    const totalViews = listings.reduce((sum, l) => sum + l.viewCount, 0);
    return { active, drafts, totalViews };
  }, [listings]);

  if (guard !== 'authorized') {
    return (
      <>
        <Navbar />
        <div
          className="pt-16 flex items-center justify-center"
          style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}
        >
          <p className="text-sm text-[var(--color-text-tertiary)]">
            {guard === 'checking' ? 'Vérification de votre accès…' : 'Redirection…'}
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="pt-16" style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Header */}
          <header className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h1
                className="text-2xl font-bold text-[var(--color-text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Espace agent
              </h1>
              <p className="text-sm text-[var(--color-text-tertiary)] mt-1">
                Gérez vos annonces et suivez leur performance.
              </p>
            </div>
            <Link
              href="/agent/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-md)] text-sm font-semibold text-white transition-colors flex-shrink-0"
              style={{ background: 'var(--color-accent-primary)' }}
            >
              <Plus className="w-4 h-4" />
              Publier une annonce
            </Link>
          </header>

          {/* KPIs — adossés à des données réelles (#21 débloque leads + taux de réponse) */}
          <section className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8" aria-label="Statistiques">
            <KpiCard
              icon={<CheckCircle2 className="w-4 h-4" />}
              label="Annonces actives"
              value={loading ? '—' : kpis.active}
            />
            <KpiCard
              icon={<FileText className="w-4 h-4" />}
              label="Brouillons"
              value={loading ? '—' : kpis.drafts}
            />
            <KpiCard
              icon={<Eye className="w-4 h-4" />}
              label="Vues cumulées"
              value={loading ? '—' : kpis.totalViews.toLocaleString('fr-FR')}
            />
            <KpiCard
              icon={<Users className="w-4 h-4" />}
              label="Leads reçus"
              value={leadsLoading || !leadsStats ? '—' : leadsStats.total}
            />
            <KpiCard
              icon={<TrendingUp className="w-4 h-4" />}
              label="Taux de réponse"
              value={
                leadsLoading || !leadsStats
                  ? '—'
                  : `${leadsStats.responseRatePct.toLocaleString('fr-FR')} %`
              }
            />
          </section>

          {/* Listings table */}
          <section aria-label="Mes annonces">
            <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-3">Mes annonces</h2>

            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-14 rounded-[var(--radius-md)] animate-pulse border border-[var(--color-border-default)]"
                    style={{ background: 'var(--color-bg-elevated)' }}
                  />
                ))}
              </div>
            ) : listings.length === 0 ? (
              <EmptyState
                illustration="default"
                title="Aucune annonce pour l’instant"
                description="Publiez votre première annonce pour la retrouver ici et suivre ses performances."
                action={{ label: 'Publier une annonce', href: '/agent/new' }}
              />
            ) : (
              <div
                className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border-default)]"
                style={{ background: 'var(--color-bg-elevated)' }}
              >
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[var(--color-text-tertiary)] border-b border-[var(--color-border-default)]">
                      <th className="px-4 py-3 font-medium">Bien</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Prix</th>
                      <th className="px-4 py-3 font-medium">Statut</th>
                      <th className="px-4 py-3 font-medium text-right">Vues</th>
                      <th className="px-4 py-3 font-medium">Publiée le</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listings.map((listing) => (
                      <tr
                        key={listing.id}
                        className="border-b border-[var(--color-border-default)] last:border-0 hover:bg-[var(--color-surface-subtle)] transition-colors"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div
                              className="w-12 h-10 rounded-md flex-shrink-0 bg-cover bg-center bg-[var(--color-surface-subtle)]"
                              style={{ backgroundImage: `url(${listing.images?.[0] ?? ''})` }}
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-[var(--color-text-primary)] line-clamp-1">
                                {listing.title}
                              </p>
                              <p className="text-xs text-[var(--color-text-tertiary)]">{listing.city}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[var(--color-text-secondary)]">{listing.type}</td>
                        <td className="px-4 py-3 font-semibold text-[var(--color-text-primary)]">
                          {formatPrice(listing)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={listing.status} />
                        </td>
                        <td className="px-4 py-3 text-right text-[var(--color-text-secondary)]">
                          {listing.viewCount.toLocaleString('fr-FR')}
                        </td>
                        <td className="px-4 py-3 text-[var(--color-text-tertiary)]">
                          {formatDate(listing.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Leads (#21) — reçus sur les annonces de l'agent */}
          <section aria-label="Mes leads" className="mt-10">
            <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-3">Mes leads</h2>

            {leadsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-14 rounded-[var(--radius-md)] animate-pulse border border-[var(--color-border-default)]"
                    style={{ background: 'var(--color-bg-elevated)' }}
                  />
                ))}
              </div>
            ) : leads.length === 0 ? (
              <EmptyState
                illustration="search"
                title="Aucun lead pour l’instant"
                description="Les demandes de contact et offres reçues sur vos annonces apparaîtront ici."
              />
            ) : (
              <div
                className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border-default)]"
                style={{ background: 'var(--color-bg-elevated)' }}
              >
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[var(--color-text-tertiary)] border-b border-[var(--color-border-default)]">
                      <th className="px-4 py-3 font-medium">Contact</th>
                      <th className="px-4 py-3 font-medium">Bien</th>
                      <th className="px-4 py-3 font-medium">Source</th>
                      <th className="px-4 py-3 font-medium">Statut</th>
                      <th className="px-4 py-3 font-medium">Reçu le</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leads.map((lead) => (
                      <tr
                        key={lead.id}
                        className="border-b border-[var(--color-border-default)] last:border-0 hover:bg-[var(--color-surface-subtle)] transition-colors"
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-[var(--color-text-primary)] line-clamp-1">{lead.name}</p>
                          <p className="text-xs text-[var(--color-text-tertiary)]">{lead.email}</p>
                        </td>
                        <td className="px-4 py-3 text-[var(--color-text-secondary)] line-clamp-1">
                          {lead.listing?.title ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                          {LEAD_SOURCE_LABEL[lead.source]}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                              LEAD_STATUS_META[lead.status].className,
                            )}
                          >
                            {LEAD_STATUS_META[lead.status].label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[var(--color-text-tertiary)]">
                          {formatDate(lead.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
      <Footer />
    </>
  );
}
