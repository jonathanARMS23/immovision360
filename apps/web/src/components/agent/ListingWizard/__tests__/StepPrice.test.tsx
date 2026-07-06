import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { StepPrice } from '../steps';
import { INITIAL_WIZARD_DATA, type WizardData } from '../types';
import type { AdHocEstimate } from '@/lib/api';

/**
 * C3 étape 5 — rebranchement de l'estimation indicative sur l'endpoint réel
 * `POST /ai/estimate` (E1). Vérifie l'appel API, l'affichage de la fourchette,
 * le cas `insufficient` (pas de prix inventé) et l'échec API (message honnête).
 */

const estimate = vi.fn();

vi.mock('@/lib/api', () => ({
  agentApi: { uploadPhotos: vi.fn() },
  estimateApi: { estimate: (...args: unknown[]) => estimate(...args) },
}));

vi.mock('@/components/map/MapboxListingsMap', () => ({
  MapboxListingsMap: () => <div data-testid="mock-map" />,
}));

const RESULT: AdHocEstimate = {
  estimate: { low: 900_000, mid: 1_000_000, high: 1_100_000, confidence: 0.7, model: 'heuristic' },
  pricePerM2: 10_000,
  comparablesCount: 3,
  neighborhoodAvgPricePerM2: 10_000,
  condition: 'GOOD',
  conditionFactor: 1,
  basedOn: 'comparables',
  disclaimer: 'Estimation indicative.',
  generatedAt: '2026-07-06T00:00:00.000Z',
};

function make(overrides: Partial<WizardData> = {}): WizardData {
  return { ...INITIAL_WIZARD_DATA, city: 'Paris', surface: 100, rooms: 4, ...overrides };
}

describe('StepPrice — rebranchement sur POST /ai/estimate', () => {
  beforeEach(() => {
    estimate.mockReset();
    estimate.mockResolvedValue(RESULT);
  });
  afterEach(() => cleanup());

  it('appelle estimateApi.estimate avec ville/type/surface/pièces', async () => {
    render(<StepPrice data={make()} update={vi.fn()} />);
    await waitFor(() => expect(estimate).toHaveBeenCalledTimes(1));
    expect(estimate).toHaveBeenCalledWith({
      city: 'Paris',
      type: 'SALE',
      surface: 100,
      rooms: 4,
    });
  });

  it('affiche la fourchette renvoyée par l\'API', async () => {
    render(<StepPrice data={make()} update={vi.fn()} />);
    const card = await screen.findByTestId('indicative-estimate');
    expect(card).toHaveTextContent('900 k€');
    expect(card).toHaveTextContent('1,10 M€');
  });

  it('pré-remplit le prix via "Utiliser" (médiane API)', async () => {
    const update = vi.fn();
    render(<StepPrice data={make()} update={update} />);
    await screen.findByTestId('indicative-estimate');
    fireEvent.click(screen.getByRole('button', { name: /utiliser/i }));
    expect(update).toHaveBeenCalledWith({ price: 1_000_000 });
  });

  it('gère le cas insufficient sans fourchette inventée', async () => {
    estimate.mockResolvedValueOnce({ ...RESULT, basedOn: 'insufficient', comparablesCount: 0 });
    render(<StepPrice data={make()} update={vi.fn()} />);
    expect(await screen.findByTestId('indicative-estimate-insufficient')).toBeInTheDocument();
    expect(screen.queryByTestId('indicative-estimate')).toBeNull();
  });

  it('affiche un message honnête si l\'API échoue', async () => {
    estimate.mockRejectedValueOnce(new Error('down'));
    render(<StepPrice data={make()} update={vi.fn()} />);
    expect(await screen.findByTestId('estimate-unavailable')).toBeInTheDocument();
    expect(screen.queryByTestId('indicative-estimate')).toBeNull();
  });

  it('ne déclenche aucun appel tant que ville/surface sont incomplètes', () => {
    render(<StepPrice data={make({ city: '', surface: 0 })} update={vi.fn()} />);
    expect(estimate).not.toHaveBeenCalled();
  });
});
