'use client';

import { useState } from 'react';
import { HandCoins, Check, ChevronUp } from 'lucide-react';
import { Btn } from '@/components/ui';
import { listingsApi, ApiError } from '@/lib/api';

/**
 * Formulaire d'offre inline (Epic B7).
 *
 * Remplace un simple bouton par un dépliage inline (pas de modale) : au clic
 * sur « Faire une offre », un champ montant pré-rempli à 96 % du prix affiché
 * apparaît, accompagné des coordonnées de l'acheteur. La soumission crée un
 * lead (ContactRequest) avec `offerAmount` renseigné côté backend
 * (POST /listings/:id/offer).
 *
 * Composant volontairement autonome et découplé de page.tsx (fichier partagé
 * touché par B5/B6/B8) pour limiter les conflits.
 */

/** Part du prix affiché utilisée comme montant d'offre par défaut. */
export const DEFAULT_OFFER_RATIO = 0.96;

export interface InlineOfferFormProps {
  listingId: string;
  /** Prix affiché du bien, en euros. */
  price: number;
  /** Titre du bien, pour l'accessibilité et le contexte. */
  listingTitle?: string;
}

type Status = 'idle' | 'submitting' | 'success' | 'error';

function suggestedAmount(price: number): number {
  return Math.round(price * DEFAULT_OFFER_RATIO);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function InlineOfferForm({ listingId, price, listingTitle }: InlineOfferFormProps) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<string>(() => String(suggestedAmount(price)));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);

  const amountNumber = Number(amount);
  const amountValid = Number.isFinite(amountNumber) && amountNumber > 0;
  const emailValid = EMAIL_RE.test(email.trim());
  const nameValid = name.trim().length > 0;
  const formValid = amountValid && emailValid && nameValid;

  const inputClass =
    'w-full px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-primary)] text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] focus:outline-none focus:border-[var(--color-accent-primary)] transition-colors';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!formValid || status === 'submitting') return;

    setStatus('submitting');
    setError(null);
    try {
      await listingsApi.makeOffer(listingId, {
        offerAmount: amountNumber,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
      });
      setStatus('success');
    } catch (err) {
      setStatus('error');
      setError(
        err instanceof ApiError
          ? err.message
          : "Une erreur est survenue. Réessayez dans un instant.",
      );
    }
  }

  if (status === 'success') {
    return (
      <div
        data-testid="offer-success"
        className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4 text-center"
        style={{ background: 'var(--color-gold-light)' }}
      >
        <div className="flex items-center justify-center gap-2 mb-1">
          <Check className="w-4 h-4" style={{ color: 'var(--color-gold)' }} />
          <span className="text-sm font-semibold" style={{ color: 'var(--color-gold)' }}>
            Offre transmise
          </span>
        </div>
        <p className="text-xs text-[var(--color-text-secondary)]">
          L&apos;agent vous recontactera très prochainement.
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <Btn
        variant="gold"
        size="lg"
        fullWidth
        icon={<HandCoins className="w-4 h-4" />}
        onClick={() => setOpen(true)}
      >
        Faire une offre
      </Btn>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="offer-form"
      className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4 space-y-3"
      style={{ background: 'var(--color-bg-primary)' }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <HandCoins className="w-4 h-4 text-[var(--color-gold)]" />
          <span className="text-sm font-semibold text-[var(--color-text-primary)]">
            Votre offre
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Réduire le formulaire d'offre"
          className="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>

      <div>
        <label
          htmlFor="offer-amount"
          className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1"
        >
          Montant proposé (€)
        </label>
        <div className="relative">
          <input
            id="offer-amount"
            type="number"
            inputMode="numeric"
            min={1}
            step={1000}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={inputClass}
            aria-label="Montant de l'offre en euros"
          />
        </div>
        <p className="mt-1 text-xs text-[var(--color-text-tertiary)]">
          Suggéré : 96 % du prix affiché
        </p>
      </div>

      <div>
        <label htmlFor="offer-name" className="sr-only">
          Votre nom
        </label>
        <input
          id="offer-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Votre nom"
          className={inputClass}
          autoComplete="name"
        />
      </div>

      <div>
        <label htmlFor="offer-email" className="sr-only">
          Votre email
        </label>
        <input
          id="offer-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Votre email"
          className={inputClass}
          autoComplete="email"
        />
      </div>

      <div>
        <label htmlFor="offer-phone" className="sr-only">
          Votre téléphone (optionnel)
        </label>
        <input
          id="offer-phone"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Téléphone (optionnel)"
          className={inputClass}
          autoComplete="tel"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-[var(--color-danger)]">
          {error}
        </p>
      )}

      <Btn
        type="submit"
        variant="gold"
        size="lg"
        fullWidth
        loading={status === 'submitting'}
        disabled={!formValid}
      >
        Envoyer mon offre
      </Btn>
      {listingTitle && <span className="sr-only">pour {listingTitle}</span>}
    </form>
  );
}
