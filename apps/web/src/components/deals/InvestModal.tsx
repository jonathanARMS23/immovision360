'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X, Loader2, CheckCircle2, Ticket } from 'lucide-react';
import { Badge, Btn } from '@/components/ui';
import { formatNumber } from '@/lib/utils';
import { ApiError, investmentsApi } from '@/lib/api';

const MIN_TICKET = 10_000;
const STEP = 1_000;

interface InvestModalProps {
  dealId: string;
  dealTitle?: string;
  minTicket?: number;
  maxTicket?: number;
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

type InvestError = { kind: 'kyc' } | { kind: 'generic'; message: string };

/** Traduit une erreur API en erreur typée, différenciée selon le status HTTP (et KYC vs rôle pour le 403). */
function classifyError(err: unknown): InvestError {
  if (err instanceof ApiError) {
    if (err.status === 403 && /kyc|vérif|verif/i.test(err.message)) {
      return { kind: 'kyc' };
    }
    switch (err.status) {
      case 403:
        return { kind: 'generic', message: "Votre compte n'est pas habilité à investir (rôle investisseur requis)." };
      case 400:
        return { kind: 'generic', message: `Montant insuffisant : le ticket minimum est de ${formatNumber(MIN_TICKET)} €.` };
      case 409:
        return { kind: 'generic', message: "Ce deal n'est plus ouvert à la souscription." };
      default:
        return { kind: 'generic', message: err.message || "Une erreur est survenue lors de l'investissement." };
    }
  }
  return { kind: 'generic', message: "Une erreur est survenue lors de l'investissement." };
}

export function InvestModal({
  dealId,
  dealTitle,
  minTicket,
  maxTicket,
  open,
  onClose,
  onSuccess,
}: InvestModalProps) {
  const initialAmount = Math.max(minTicket ?? MIN_TICKET, MIN_TICKET);
  const [amount, setAmount] = useState<number>(initialAmount);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<InvestError | null>(null);
  const [success, setSuccess] = useState(false);

  // Réinitialise l'état à l'ouverture (ou si minTicket change pendant l'ouverture).
  // Ajustement PENDANT le rendu (pattern React recommandé) plutôt qu'un effet
  // avec setState synchrone.
  const openKey = open ? String(minTicket ?? MIN_TICKET) : null;
  const [syncedKey, setSyncedKey] = useState<string | null>(null);
  if (openKey !== syncedKey) {
    setSyncedKey(openKey);
    if (openKey !== null) {
      setAmount(Math.max(minTicket ?? MIN_TICKET, MIN_TICKET));
      setError(null);
      setSuccess(false);
      setLoading(false);
    }
  }

  // Fermeture automatique après succès.
  useEffect(() => {
    if (!success) return;
    const t = setTimeout(() => {
      onSuccess?.();
      onClose();
    }, 2500);
    return () => clearTimeout(t);
  }, [success, onClose, onSuccess]);

  if (!open) return null;

  const clientError =
    amount < MIN_TICKET
      ? `Le montant minimum est de ${formatNumber(MIN_TICKET)} €.`
      : amount % STEP !== 0
        ? `Le montant doit être un multiple de ${formatNumber(STEP)} €.`
        : maxTicket != null && amount > maxTicket
          ? `Le ticket maximum est de ${formatNumber(maxTicket)} €.`
          : '';

  const canSubmit = clientError === '' && !loading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setLoading(true);
    try {
      await investmentsApi.create({ dealId, amount });
      setSuccess(true);
    } catch (err) {
      setError(classifyError(err));
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    background: 'var(--color-bg-secondary)',
    border: '1.5px solid var(--color-border-default)',
    color: 'var(--color-text-primary)',
    fontFamily: 'var(--font-sans)',
  } as const;

  return (
    <div
      className="fixed inset-0 z-[500] flex items-center justify-center p-4"
      style={{ background: 'rgba(13,15,26,0.7)', backdropFilter: 'blur(8px)' }}
      onClick={(e) => e.target === e.currentTarget && !loading && onClose()}
    >
      <div
        className="w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
        style={{ background: 'var(--color-bg-elevated)', border: '1px solid var(--color-border-default)' }}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-6 pb-4">
          <div>
            <h2
              className="text-xl font-bold"
              style={{ fontFamily: 'var(--font-display)', color: 'var(--color-text-primary)' }}
            >
              Investir
            </h2>
            {dealTitle && (
              <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
                {dealTitle}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--color-surface-subtle)] transition-colors disabled:opacity-50"
            style={{ color: 'var(--color-text-tertiary)' }}
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {success ? (
          <div className="px-6 pb-8 pt-2 flex flex-col items-center text-center">
            <CheckCircle2 className="w-12 h-12 mb-3" style={{ color: 'var(--color-success)' }} />
            <p className="text-base font-semibold" style={{ color: 'var(--color-text-primary)' }}>
              Investissement confirmé
            </p>
            <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>
              Votre souscription de {formatNumber(amount)} € a bien été enregistrée.
            </p>
            <Btn variant="secondary" size="md" fullWidth className="mt-5" onClick={onClose}>
              Fermer
            </Btn>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="px-6 pb-6 space-y-4">
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--color-text-tertiary)' }}>
              <Ticket className="w-3.5 h-3.5" />
              <span>
                Ticket min {formatNumber(minTicket ?? MIN_TICKET)} €
                {maxTicket != null && <> · max {formatNumber(maxTicket)} €</>}
              </span>
            </div>

            <div>
              <label
                htmlFor="invest-amount"
                className="block text-sm font-medium mb-1.5"
                style={{ color: 'var(--color-text-primary)' }}
              >
                Montant de l&apos;investissement (€)
              </label>
              <input
                id="invest-amount"
                type="number"
                min={MIN_TICKET}
                step={STEP}
                value={Number.isNaN(amount) ? '' : amount}
                onChange={(e) => setAmount(e.target.valueAsNumber)}
                className="w-full px-4 py-2.5 rounded-lg text-sm outline-none transition-all"
                style={inputStyle}
                onFocus={(e) => (e.target.style.borderColor = 'var(--color-accent-primary)')}
                onBlur={(e) => (e.target.style.borderColor = 'var(--color-border-default)')}
              />
              <p className="text-xs mt-1.5" style={{ color: 'var(--color-text-tertiary)' }}>
                Minimum {formatNumber(MIN_TICKET)} €, par tranches de {formatNumber(STEP)} €.
              </p>
            </div>

            {clientError && (
              <div className="flex items-center gap-2">
                <Badge variant="warning" size="sm">
                  Vérifier
                </Badge>
                <span className="text-sm" style={{ color: 'var(--color-warning)' }}>
                  {clientError}
                </span>
              </div>
            )}

            {error && error.kind === 'generic' && (
              <p
                className="text-sm px-3 py-2 rounded-lg"
                style={{ background: 'rgba(139,31,31,0.08)', color: 'var(--color-danger)' }}
              >
                {error.message}
              </p>
            )}

            {error && error.kind === 'kyc' && (
              <div
                className="text-sm px-3 py-2 rounded-lg space-y-1.5"
                style={{ background: 'rgba(139,31,31,0.08)', color: 'var(--color-danger)' }}
              >
                <p>
                  Votre vérification d&apos;identité (KYC) n&apos;est pas encore validée. Vous devez la
                  compléter avant d&apos;investir.
                </p>
                <Link
                  href="/pe"
                  className="text-sm font-medium underline"
                  style={{ color: 'var(--color-accent-primary)' }}
                >
                  Aller à Paramètres &gt; Vérification d&apos;identité
                </Link>
              </div>
            )}

            <Btn variant="primary" size="md" fullWidth disabled={!canSubmit}>
              {loading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Traitement...
                </span>
              ) : (
                `Confirmer ${formatNumber(Number.isNaN(amount) ? 0 : amount)} €`
              )}
            </Btn>
          </form>
        )}
      </div>
    </div>
  );
}
