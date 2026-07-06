import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { EstimateForm } from '../EstimateForm';
import type { AdHocEstimate } from '@/lib/api';

/**
 * Behaviour spec — page publique d'estimation (Epic E1).
 * Couvre : validation (submit désactivé), soumission → fourchette + disclaimer,
 * cas `basedOn: 'insufficient'` (pas de prix inventé), capture de lead,
 * et erreur API honnête.
 */

const estimate = vi.fn();
const captureLead = vi.fn();

vi.mock('@/lib/api', () => ({
  estimateApi: {
    estimate: (...args: unknown[]) => estimate(...args),
    captureLead: (...args: unknown[]) => captureLead(...args),
  },
  ApiError: class ApiError extends Error {
    status?: number;
    constructor(message: string, status?: number) {
      super(message);
      this.status = status;
    }
  },
}));

vi.mock('@/lib/geocode', () => ({
  geocodeAddress: vi.fn().mockResolvedValue([]),
}));

const RESULT: AdHocEstimate = {
  estimate: { low: 900_000, mid: 1_000_000, high: 1_100_000, confidence: 0.7, model: 'heuristic' },
  pricePerM2: 10_000,
  comparablesCount: 3,
  neighborhoodAvgPricePerM2: 10_000,
  condition: 'GOOD',
  conditionFactor: 1,
  basedOn: 'comparables',
  disclaimer: 'Estimation indicative, non contractuelle.',
  generatedAt: '2026-07-06T00:00:00.000Z',
};

function fillValidForm() {
  fireEvent.change(screen.getByLabelText('Ville'), { target: { value: 'Paris' } });
  fireEvent.change(screen.getByLabelText('Surface (m²)'), { target: { value: '75' } });
}

describe('EstimateForm', () => {
  beforeEach(() => {
    estimate.mockReset();
    captureLead.mockReset();
    estimate.mockResolvedValue(RESULT);
    captureLead.mockResolvedValue({ leadId: 'lead-1', status: 'NEW', estimate: RESULT });
  });

  afterEach(() => cleanup());

  it('laisse le bouton "Estimer" désactivé tant que ville/surface sont vides', () => {
    render(<EstimateForm />);
    expect(screen.getByRole('button', { name: /estimer mon bien/i })).toBeDisabled();
  });

  it('active le bouton une fois ville + surface renseignées', () => {
    render(<EstimateForm />);
    fillValidForm();
    expect(screen.getByRole('button', { name: /estimer mon bien/i })).toBeEnabled();
  });

  it('soumet et affiche la fourchette + le disclaimer', async () => {
    render(<EstimateForm />);
    fillValidForm();
    fireEvent.submit(screen.getByTestId('estimate-form'));

    await waitFor(() => expect(estimate).toHaveBeenCalledTimes(1));
    expect(estimate).toHaveBeenCalledWith(
      expect.objectContaining({ city: 'Paris', surface: 75, type: 'SALE', condition: 'GOOD' }),
    );

    const result = await screen.findByTestId('estimate-result');
    expect(result).toHaveTextContent('900 k€');
    expect(result).toHaveTextContent('1,10 M€');
    expect(screen.getByTestId('estimate-disclaimer')).toHaveTextContent(/indicative/i);
  });

  it('gère le cas insufficient sans afficher de prix inventé', async () => {
    estimate.mockResolvedValueOnce({ ...RESULT, basedOn: 'insufficient', comparablesCount: 0 });
    render(<EstimateForm />);
    fillValidForm();
    fireEvent.submit(screen.getByTestId('estimate-form'));

    const result = await screen.findByTestId('estimate-result');
    expect(result).toHaveTextContent(/données insuffisantes/i);
    expect(result).not.toHaveTextContent('900 k€');
  });

  it('affiche une erreur honnête si l\'API échoue', async () => {
    estimate.mockRejectedValueOnce(new Error('Network down'));
    render(<EstimateForm />);
    fillValidForm();
    fireEvent.submit(screen.getByTestId('estimate-form'));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByTestId('estimate-result')).toBeNull();
  });

  it('capture un lead après estimation puis affiche le succès', async () => {
    render(<EstimateForm />);
    fillValidForm();
    fireEvent.submit(screen.getByTestId('estimate-form'));
    await screen.findByTestId('estimate-result');

    fireEvent.change(screen.getByPlaceholderText(/votre nom/i), { target: { value: 'Jean Dupont' } });
    fireEvent.change(screen.getByPlaceholderText(/votre email/i), { target: { value: 'jean@example.com' } });

    const submit = screen.getByRole('button', { name: /recevoir mon rapport/i });
    expect(submit).toBeEnabled();
    fireEvent.submit(screen.getByTestId('lead-form'));

    await waitFor(() => expect(captureLead).toHaveBeenCalledTimes(1));
    expect(captureLead).toHaveBeenCalledWith(
      expect.objectContaining({ city: 'Paris', name: 'Jean Dupont', email: 'jean@example.com' }),
    );
    expect(await screen.findByTestId('lead-success')).toBeInTheDocument();
  });
});
