import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { useAppStore } from '@/store/app.store';
import type { AgentListing, AgentLeadsResponse } from '@/lib/api';

/**
 * C2 + #21 — Agent dashboard `/agent`.
 * `next/navigation` and `@/lib/api` are mocked: we assert the role guard
 * redirects non-agents, KPIs render from real data (dont leads reçus + taux de
 * réponse, débloqués par `GET /agent/leads`), et la table des leads / empty state.
 */

const { replaceMock } = vi.hoisted(() => ({ replaceMock: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('@/lib/api', () => ({
  agentApi: { getMyListings: vi.fn(), getLeads: vi.fn() },
}));

import { agentApi } from '@/lib/api';
import AgentDashboardPage from '../page';

const getMyListings = vi.mocked(agentApi.getMyListings);
const getLeads = vi.mocked(agentApi.getLeads);

const LEADS_RESPONSE: AgentLeadsResponse = {
  data: [
    {
      id: 'lead1',
      name: 'Jean Client',
      email: 'jean@client.io',
      phone: null,
      source: 'OFFER',
      status: 'CONTACTED',
      offerAmount: 480000,
      createdAt: '2026-06-05T10:00:00.000Z',
      listing: { id: 'l3', title: 'Loft Marais' },
    },
  ],
  meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
  stats: {
    total: 5,
    byStatus: { NEW: 2, CONTACTED: 2, CONVERTED: 1, CLOSED: 0 },
    bySource: { CONTACT: 3, OFFER: 2, ESTIMATE: 0 },
    responseRatePct: 60,
  },
};

const LISTINGS: AgentListing[] = [
  {
    id: 'l1',
    title: 'Appartement Haussmannien',
    city: 'Paris',
    price: 1_250_000,
    type: 'Vente',
    status: 'ACTIVE',
    viewCount: 320,
    images: [],
    createdAt: '2026-06-01T10:00:00.000Z',
  },
  {
    id: 'l2',
    title: 'Studio à louer',
    city: 'Lyon',
    price: 850,
    type: 'Location',
    status: 'DRAFT',
    viewCount: 12,
    images: [],
    createdAt: '2026-06-10T10:00:00.000Z',
  },
];

function setAuth(role: string | null) {
  if (role === null) {
    localStorage.removeItem('iv_token');
    useAppStore.setState({ user: null });
    return;
  }
  localStorage.setItem('iv_token', 'test-token');
  useAppStore.setState({ user: { id: 'u1', email: 'a@b.c', role } });
}

beforeEach(() => {
  localStorage.clear();
  useAppStore.setState({ user: null });
  getMyListings.mockResolvedValue(LISTINGS);
  getLeads.mockResolvedValue(LEADS_RESPONSE);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AgentDashboardPage — role guard (C2)', () => {
  it('redirects to / when there is no auth token', async () => {
    setAuth(null);

    render(<AgentDashboardPage />);

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
    expect(getMyListings).not.toHaveBeenCalled();
  });

  it('redirects to / when the user is not an agent', async () => {
    setAuth('BUYER');

    render(<AgentDashboardPage />);

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
    expect(getMyListings).not.toHaveBeenCalled();
  });

  it('grants access to an AGENT and loads their listings', async () => {
    setAuth('AGENT');

    render(<AgentDashboardPage />);

    await waitFor(() => expect(getMyListings).toHaveBeenCalled());
    expect(replaceMock).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Espace agent' })).toBeInTheDocument();
  });

  it('grants access to an ADMIN too', async () => {
    setAuth('ADMIN');

    render(<AgentDashboardPage />);

    await waitFor(() => expect(getMyListings).toHaveBeenCalled());
    expect(replaceMock).not.toHaveBeenCalled();
  });
});

describe('AgentDashboardPage — content (C2)', () => {
  beforeEach(() => setAuth('AGENT'));

  it('renders KPIs from real data (active, drafts, cumulative views)', async () => {
    render(<AgentDashboardPage />);

    expect(await screen.findByText('Annonces actives')).toBeInTheDocument();
    expect(screen.getByText('Brouillons')).toBeInTheDocument();
    expect(screen.getByText('Vues cumulées')).toBeInTheDocument();

    // 1 ACTIVE, 1 DRAFT, 320 + 12 = 332 cumulative views.
    await waitFor(() => expect(screen.getByText('332')).toBeInTheDocument());
  });

  it('renders the listings table including DRAFT with a status badge', async () => {
    render(<AgentDashboardPage />);

    expect(await screen.findByText('Appartement Haussmannien')).toBeInTheDocument();
    expect(screen.getByText('Studio à louer')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Brouillon')).toBeInTheDocument();
  });

  it('provides a "Publier une annonce" CTA pointing to /agent/new', async () => {
    render(<AgentDashboardPage />);

    const cta = await screen.findByRole('link', { name: /publier une annonce/i });
    expect(cta).toHaveAttribute('href', '/agent/new');
  });

  it('renders the leads KPIs from GET /agent/leads (total + taux de réponse)', async () => {
    render(<AgentDashboardPage />);

    expect(await screen.findByText('Leads reçus')).toBeInTheDocument();
    expect(screen.getByText('Taux de réponse')).toBeInTheDocument();
    await waitFor(() => expect(getLeads).toHaveBeenCalled());
    // total = 5, responseRatePct = 60 → "60 %"
    await waitFor(() => expect(screen.getByText('5')).toBeInTheDocument());
    expect(screen.getByText('60 %')).toBeInTheDocument();
  });

  it('renders the leads table (contact, source, statut)', async () => {
    render(<AgentDashboardPage />);

    expect(await screen.findByText('Jean Client')).toBeInTheDocument();
    expect(screen.getByText('jean@client.io')).toBeInTheDocument();
    expect(screen.getByText('Offre')).toBeInTheDocument();
    expect(screen.getByText('Contacté')).toBeInTheDocument();
  });

  it('shows an empty state when the agent has no leads', async () => {
    getLeads.mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
      stats: {
        total: 0,
        byStatus: { NEW: 0, CONTACTED: 0, CONVERTED: 0, CLOSED: 0 },
        bySource: { CONTACT: 0, OFFER: 0, ESTIMATE: 0 },
        responseRatePct: 0,
      },
    });

    render(<AgentDashboardPage />);

    expect(await screen.findByText('Aucun lead pour l’instant')).toBeInTheDocument();
  });

  it('shows an empty state when the agent has no listings', async () => {
    getMyListings.mockResolvedValue([]);

    render(<AgentDashboardPage />);

    expect(await screen.findByText('Aucune annonce pour l’instant')).toBeInTheDocument();
  });
});
