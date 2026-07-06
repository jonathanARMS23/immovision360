import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { InlineOfferForm, DEFAULT_OFFER_RATIO } from '../InlineOfferForm';

/**
 * Behaviour spec — formulaire d'offre inline (Epic B7).
 * Couvre : dépliage inline au clic, montant pré-rempli à 96 % du prix,
 * validation (submit désactivé tant que le formulaire est invalide),
 * soumission → appel API avec le bon payload, et état de succès.
 */

const makeOffer = vi.fn();

vi.mock('@/lib/api', () => ({
  listingsApi: {
    makeOffer: (...args: unknown[]) => makeOffer(...args),
  },
  // Rejouée telle quelle par le composant pour typer les erreurs.
  ApiError: class ApiError extends Error {
    status?: number;
    constructor(message: string, status?: number) {
      super(message);
      this.status = status;
    }
  },
}));

const PRICE = 1_000_000;
const LISTING_ID = 'listing-1';

describe('InlineOfferForm', () => {
  beforeEach(() => {
    makeOffer.mockReset();
    makeOffer.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it('affiche uniquement le bouton "Faire une offre" au repos', () => {
    render(<InlineOfferForm listingId={LISTING_ID} price={PRICE} />);
    expect(screen.getByRole('button', { name: /faire une offre/i })).toBeInTheDocument();
    expect(screen.queryByTestId('offer-form')).toBeNull();
  });

  it('déplie le formulaire inline au clic sur le bouton', async () => {
    render(<InlineOfferForm listingId={LISTING_ID} price={PRICE} />);
    fireEvent.click(screen.getByRole('button', { name: /faire une offre/i }));
    expect(screen.getByTestId('offer-form')).toBeInTheDocument();
  });

  it('pré-remplit le montant à 96 % du prix affiché', () => {
    render(<InlineOfferForm listingId={LISTING_ID} price={PRICE} />);
    fireEvent.click(screen.getByRole('button', { name: /faire une offre/i }));
    const amountInput = screen.getByLabelText(/montant de l'offre/i) as HTMLInputElement;
    expect(Number(amountInput.value)).toBe(Math.round(PRICE * DEFAULT_OFFER_RATIO));
    expect(Number(amountInput.value)).toBe(960_000);
  });

  it('laisse le bouton d\'envoi désactivé tant que nom/email sont vides', () => {
    render(<InlineOfferForm listingId={LISTING_ID} price={PRICE} />);
    fireEvent.click(screen.getByRole('button', { name: /faire une offre/i }));
    expect(screen.getByRole('button', { name: /envoyer mon offre/i })).toBeDisabled();
  });

  it('soumet l\'offre avec le bon payload puis affiche le succès', async () => {
    render(<InlineOfferForm listingId={LISTING_ID} price={PRICE} />);
    fireEvent.click(screen.getByRole('button', { name: /faire une offre/i }));

    fireEvent.change(screen.getByPlaceholderText(/votre nom/i), { target: { value: 'Jean Dupont' } });
    fireEvent.change(screen.getByPlaceholderText(/votre email/i), { target: { value: 'jean@example.com' } });

    const submit = screen.getByRole('button', { name: /envoyer mon offre/i });
    expect(submit).toBeEnabled();
    fireEvent.submit(screen.getByTestId('offer-form'));

    await waitFor(() => expect(makeOffer).toHaveBeenCalledTimes(1));
    expect(makeOffer).toHaveBeenCalledWith(LISTING_ID, {
      offerAmount: 960_000,
      name: 'Jean Dupont',
      email: 'jean@example.com',
      phone: undefined,
    });

    expect(await screen.findByTestId('offer-success')).toBeInTheDocument();
  });

  it('affiche un message d\'erreur si l\'API échoue', async () => {
    makeOffer.mockRejectedValueOnce(new Error('Network down'));
    render(<InlineOfferForm listingId={LISTING_ID} price={PRICE} />);
    fireEvent.click(screen.getByRole('button', { name: /faire une offre/i }));

    fireEvent.change(screen.getByPlaceholderText(/votre nom/i), { target: { value: 'Jean' } });
    fireEvent.change(screen.getByPlaceholderText(/votre email/i), { target: { value: 'jean@example.com' } });
    fireEvent.submit(screen.getByTestId('offer-form'));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByTestId('offer-success')).toBeNull();
  });
});
