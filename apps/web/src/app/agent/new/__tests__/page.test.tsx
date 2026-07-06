import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAppStore } from '@/store/app.store';

/**
 * C3 — `/agent/new` listing wizard. Mocks router, api, geocode and the Mapbox
 * component. Covers the role guard, step navigation with per-step validation,
 * and the final submission.
 */

const { replaceMock, pushMock } = vi.hoisted(() => ({ replaceMock: vi.fn(), pushMock: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: pushMock, prefetch: vi.fn() }),
}));

vi.mock('@/components/map/MapboxListingsMap', () => ({
  MapboxListingsMap: () => <div data-testid="mock-map" />,
}));

vi.mock('@/lib/geocode', () => ({
  geocodeAddress: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/lib/api', () => ({
  agentApi: {
    createListing: vi.fn().mockResolvedValue({ id: 'new-listing' }),
    uploadPhotos: vi.fn().mockResolvedValue([]),
  },
  // StepPrice appelle désormais l'endpoint d'estimation ad hoc E1.
  estimateApi: {
    estimate: vi.fn().mockResolvedValue({
      estimate: { low: 0, mid: 0, high: 0, confidence: 0.3, model: 'heuristic' },
      pricePerM2: 0,
      comparablesCount: 0,
      neighborhoodAvgPricePerM2: 0,
      condition: 'GOOD',
      conditionFactor: 1,
      basedOn: 'insufficient',
      disclaimer: 'Estimation indicative, non contractuelle.',
      generatedAt: '2026-07-06T00:00:00.000Z',
    }),
  },
}));

import { agentApi } from '@/lib/api';
import NewListingPage from '../page';

const createListing = vi.mocked(agentApi.createListing);

function setAuth(role: string | null) {
  if (role === null) {
    localStorage.removeItem('iv_token');
    useAppStore.setState({ user: null });
    return;
  }
  localStorage.setItem('iv_token', 'test-token');
  useAppStore.setState({ user: { id: 'u1', email: 'a@b.c', role } });
}

function heading(): string {
  return screen.getByRole('heading', { level: 1 }).textContent ?? '';
}

beforeEach(() => {
  localStorage.clear();
  useAppStore.setState({ user: null });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('NewListingPage — role guard', () => {
  it('redirects a non-agent to /', async () => {
    setAuth('BUYER');
    render(<NewListingPage />);
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
  });

  it('redirects when unauthenticated', async () => {
    setAuth(null);
    render(<NewListingPage />);
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
  });

  it('renders the wizard for an AGENT', async () => {
    setAuth('AGENT');
    render(<NewListingPage />);
    await waitFor(() => expect(heading()).toMatch(/Type/));
  });
});

describe('NewListingPage — navigation & validation', () => {
  beforeEach(() => setAuth('AGENT'));

  it('blocks advancing past location without a city', async () => {
    const user = userEvent.setup();
    render(<NewListingPage />);
    await waitFor(() => expect(heading()).toMatch(/Type/));

    // Step 1 → 2 (transaction defaults to SALE, valid).
    await user.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(heading()).toMatch(/Localisation/);

    // Try to advance without a city → validation error, stay on step.
    await user.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/ville/i);
    expect(heading()).toMatch(/Localisation/);
  });

  it('walks through all steps and submits the listing (ACTIVE)', async () => {
    const user = userEvent.setup();
    render(<NewListingPage />);
    await waitFor(() => expect(heading()).toMatch(/Type/));

    // Step 1 — transaction
    await user.click(screen.getByRole('button', { name: 'Suivant' }));

    // Step 2 — location
    expect(heading()).toMatch(/Localisation/);
    await user.type(screen.getByLabelText('Ville'), 'Paris');
    await user.click(screen.getByRole('button', { name: 'Suivant' }));

    // Step 3 — characteristics
    expect(heading()).toMatch(/Caractéristiques/);
    await user.type(screen.getByLabelText('Surface (m²)'), '80');
    await user.type(screen.getByLabelText('Pièces'), '3');
    await user.click(screen.getByRole('button', { name: 'Suivant' }));

    // Step 4 — photos (optional)
    expect(heading()).toMatch(/Photos/);
    await user.click(screen.getByRole('button', { name: 'Suivant' }));

    // Step 5 — price
    expect(heading()).toMatch(/Prix/);
    await user.type(screen.getByLabelText('Prix'), '500000');
    await user.click(screen.getByRole('button', { name: 'Suivant' }));

    // Step 6 — review
    expect(heading()).toMatch(/Récapitulatif/);
    await user.type(screen.getByLabelText('Titre'), 'Bel appartement');
    await user.click(screen.getByRole('button', { name: /Publier/ }));

    await waitFor(() => expect(createListing).toHaveBeenCalledTimes(1));
    const payload = createListing.mock.calls[0][0];
    expect(payload).toMatchObject({
      title: 'Bel appartement',
      city: 'Paris',
      surface: 80,
      rooms: 3,
      price: 500000,
      status: 'ACTIVE',
      type: 'SALE',
    });
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/agent'));
  });

  it('can go back to a previous step', async () => {
    const user = userEvent.setup();
    render(<NewListingPage />);
    await waitFor(() => expect(heading()).toMatch(/Type/));

    await user.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(heading()).toMatch(/Localisation/);
    await user.click(screen.getByRole('button', { name: 'Retour' }));
    expect(heading()).toMatch(/Type/);
  });
});
