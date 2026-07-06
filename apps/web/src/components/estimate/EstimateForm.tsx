'use client';

import { useEffect, useState } from 'react';
import { Home, Building2, MapPin, Sparkles, Info, Check } from 'lucide-react';
import { Btn } from '@/components/ui';
import { cn, formatPrice, formatPriceM2 } from '@/lib/utils';
import {
  estimateApi,
  ApiError,
  type AdHocEstimate,
  type PropertyCondition,
} from '@/lib/api';
import { geocodeAddress, type GeocodeResult } from '@/lib/geocode';

/**
 * Formulaire d'estimation publique (Epic E1 — style Zestimate, sans compte).
 *
 * L'internaute saisit adresse (autocomplete Mapbox, réutilise `lib/geocode`),
 * type, surface, pièces et état → `POST /ai/estimate` renvoie une fourchette
 * indicative. En échange du « rapport détaillé », on capture email/téléphone via
 * `POST /ai/estimate/lead` (transmis comme lead aux agents).
 *
 * Règle « aucune fausse donnée » : si l'API échoue → message d'erreur honnête,
 * jamais de fourchette inventée. Si `basedOn === 'insufficient'` → on invite à
 * laisser ses coordonnées plutôt que d'afficher un prix peu fiable.
 */

const FIELD_CLASS =
  'w-full px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] text-sm focus:outline-none focus:border-[var(--color-accent-primary)] transition-colors';

const CONDITION_OPTIONS: { value: PropertyCondition; label: string }[] = [
  { value: 'NEW', label: 'Neuf' },
  { value: 'RENOVATED', label: 'Rénové' },
  { value: 'GOOD', label: 'Bon état' },
  { value: 'TO_REFRESH', label: 'À rafraîchir' },
  { value: 'TO_RENOVATE', label: 'À rénover' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type EstimateStatus = 'idle' | 'loading' | 'done' | 'error';
type LeadStatus = 'idle' | 'submitting' | 'success' | 'error';

export function EstimateForm() {
  // ── Champs du bien ──
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [type, setType] = useState<'SALE' | 'RENT'>('SALE');
  const [surface, setSurface] = useState('');
  const [rooms, setRooms] = useState('');
  const [condition, setCondition] = useState<PropertyCondition>('GOOD');

  // ── Autocomplete adresse (même pattern que le wizard C3, sans setState synchrone) ──
  const [geoResults, setGeoResults] = useState<GeocodeResult[]>([]);
  const [geoSearching, setGeoSearching] = useState(false);
  const q = address.trim();
  const tooShort = q.length < 3;

  useEffect(() => {
    if (tooShort) return;
    let active = true;
    const timer = setTimeout(async () => {
      setGeoSearching(true);
      const found = await geocodeAddress(q);
      if (active) {
        setGeoResults(found);
        setGeoSearching(false);
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, tooShort]);

  const results = tooShort ? [] : geoResults;
  const searching = tooShort ? false : geoSearching;

  const selectPlace = (r: GeocodeResult) => {
    setAddress(r.placeName);
    setCity(r.city);
    setGeoResults([]);
  };

  // ── Estimation ──
  const [status, setStatus] = useState<EstimateStatus>('idle');
  const [result, setResult] = useState<AdHocEstimate | null>(null);
  const [error, setError] = useState<string | null>(null);

  const surfaceNumber = Number(surface);
  const roomsNumber = Number(rooms);
  const formValid = city.trim().length > 0 && Number.isFinite(surfaceNumber) && surfaceNumber > 0;

  async function handleEstimate(e: React.FormEvent) {
    e.preventDefault();
    if (!formValid || status === 'loading') return;
    setStatus('loading');
    setError(null);
    setResult(null);
    setLeadStatus('idle');
    try {
      const data = await estimateApi.estimate({
        city: city.trim(),
        address: q || undefined,
        type,
        surface: surfaceNumber,
        rooms: Number.isFinite(roomsNumber) && roomsNumber > 0 ? roomsNumber : undefined,
        condition,
      });
      setResult(data);
      setStatus('done');
    } catch (err) {
      setStatus('error');
      setError(
        err instanceof ApiError
          ? err.message
          : 'Estimation indisponible pour le moment. Réessayez dans un instant.',
      );
    }
  }

  // ── Capture de lead ──
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [leadStatus, setLeadStatus] = useState<LeadStatus>('idle');
  const [leadError, setLeadError] = useState<string | null>(null);

  const leadValid = name.trim().length > 0 && EMAIL_RE.test(email.trim());

  async function handleLead(e: React.FormEvent) {
    e.preventDefault();
    if (!leadValid || leadStatus === 'submitting') return;
    setLeadStatus('submitting');
    setLeadError(null);
    try {
      await estimateApi.captureLead({
        city: city.trim(),
        address: q || undefined,
        type,
        surface: surfaceNumber,
        rooms: Number.isFinite(roomsNumber) && roomsNumber > 0 ? roomsNumber : undefined,
        condition,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
      });
      setLeadStatus('success');
    } catch (err) {
      setLeadStatus('error');
      setLeadError(
        err instanceof ApiError
          ? err.message
          : "Envoi impossible pour le moment. Réessayez dans un instant.",
      );
    }
  }

  const insufficient = result?.basedOn === 'insufficient';

  return (
    <div className="space-y-6">
      {/* ── Formulaire du bien ── */}
      <form onSubmit={handleEstimate} data-testid="estimate-form" className="space-y-4">
        {/* Type de transaction */}
        <div className="grid grid-cols-2 gap-3">
          {([
            { value: 'SALE', label: 'Vente', icon: <Home className="w-5 h-5" /> },
            { value: 'RENT', label: 'Location', icon: <Building2 className="w-5 h-5" /> },
          ] as const).map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setType(o.value)}
              aria-pressed={type === o.value}
              className={cn(
                'flex items-center justify-center gap-2 p-3 rounded-[var(--radius-lg)] border-2 transition-colors cursor-pointer',
                type === o.value
                  ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)]/5 text-[var(--color-accent-primary)]'
                  : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)]/50',
              )}
            >
              {o.icon}
              <span className="font-semibold text-sm">{o.label}</span>
            </button>
          ))}
        </div>

        {/* Adresse + autocomplete */}
        <div className="relative">
          <label htmlFor="estimate-address" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
            Adresse
          </label>
          <input
            id="estimate-address"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="12 rue de Rivoli, Paris"
            className={FIELD_CLASS}
            autoComplete="off"
          />
          {searching && <p className="text-xs text-[var(--color-text-tertiary)] mt-1">Recherche…</p>}
          {results.length > 0 && (
            <ul
              data-testid="geocode-results"
              className="absolute z-10 mt-1 w-full rounded-[var(--radius-md)] border border-[var(--color-border-default)] shadow-[var(--shadow-lg)] overflow-hidden"
              style={{ background: 'var(--color-bg-elevated)' }}
            >
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => selectPlace(r)}
                    className="flex items-center gap-2 w-full text-left px-3 py-2 text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
                  >
                    <MapPin className="w-4 h-4 flex-shrink-0 text-[var(--color-text-tertiary)]" />
                    {r.placeName}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Ville (éditable, alimentée par l'autocomplete) */}
        <div>
          <label htmlFor="estimate-city" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
            Ville
          </label>
          <input
            id="estimate-city"
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Paris"
            className={FIELD_CLASS}
            autoComplete="address-level2"
          />
        </div>

        {/* Surface / pièces / état */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="estimate-surface" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              Surface (m²)
            </label>
            <input
              id="estimate-surface"
              type="number"
              min={1}
              value={surface}
              onChange={(e) => setSurface(e.target.value)}
              className={FIELD_CLASS}
            />
          </div>
          <div>
            <label htmlFor="estimate-rooms" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              Pièces
            </label>
            <input
              id="estimate-rooms"
              type="number"
              min={1}
              value={rooms}
              onChange={(e) => setRooms(e.target.value)}
              className={FIELD_CLASS}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="estimate-condition" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              État
            </label>
            <select
              id="estimate-condition"
              value={condition}
              onChange={(e) => setCondition(e.target.value as PropertyCondition)}
              className={FIELD_CLASS}
            >
              {CONDITION_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Btn
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={status === 'loading'}
          disabled={!formValid}
          icon={<Sparkles className="w-4 h-4" />}
        >
          Estimer mon bien
        </Btn>
      </form>

      {/* ── Erreur d'estimation (honnête, pas de fourchette inventée) ── */}
      {status === 'error' && (
        <div
          role="alert"
          className="p-4 rounded-[var(--radius-md)] border border-[var(--color-danger)]/40 text-sm text-[var(--color-danger)]"
          style={{ background: 'var(--color-bg-elevated)' }}
        >
          {error}
        </div>
      )}

      {/* ── Résultat ── */}
      {status === 'done' && result && (
        <div
          data-testid="estimate-result"
          className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border-default)]"
          style={{ background: 'var(--color-bg-elevated)' }}
        >
          {insufficient ? (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Info className="w-4 h-4 text-[var(--color-text-tertiary)]" />
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Données insuffisantes pour une fourchette fiable
                </span>
              </div>
              <p className="text-sm text-[var(--color-text-secondary)]">
                Nous n&apos;avons pas assez de biens comparables sur {city.trim()} pour afficher une
                estimation chiffrée honnête. Laissez-nous vos coordonnées : un expert vous préparera
                une estimation détaillée manuellement.
              </p>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <Sparkles className="w-4 h-4" style={{ color: 'var(--color-gold)' }} />
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  Estimation indicative
                </span>
              </div>
              <p className="text-2xl font-bold text-[var(--color-text-primary)]">
                {formatPrice(result.estimate.low, type)} – {formatPrice(result.estimate.high, type)}
              </p>
              <p className="text-xs text-[var(--color-text-tertiary)] mt-1">
                ≈ {formatPriceM2(result.pricePerM2)}
                {result.comparablesCount > 0
                  ? ` · sur ${result.comparablesCount} bien${result.comparablesCount > 1 ? 's' : ''} comparable${result.comparablesCount > 1 ? 's' : ''}`
                  : ' · basé sur les prix du quartier'}
              </p>
            </div>
          )}

          <p
            data-testid="estimate-disclaimer"
            className="mt-3 flex items-start gap-2 text-xs text-[var(--color-text-tertiary)] border-t border-[var(--color-border-default)] pt-3"
          >
            <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
            <span>{result.disclaimer || 'Estimation indicative, non contractuelle.'}</span>
          </p>
        </div>
      )}

      {/* ── Capture de lead ── */}
      {status === 'done' && result && leadStatus !== 'success' && (
        <form
          onSubmit={handleLead}
          data-testid="lead-form"
          className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border-default)] space-y-3"
          style={{ background: 'var(--color-bg-primary)' }}
        >
          <div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)]">
              Recevez le rapport détaillé
            </p>
            <p className="text-xs text-[var(--color-text-tertiary)]">
              Comparables, historique de prix et conseils d&apos;un expert — gratuitement.
            </p>
          </div>
          <div>
            <label htmlFor="lead-name" className="sr-only">
              Votre nom
            </label>
            <input
              id="lead-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Votre nom"
              className={FIELD_CLASS}
              autoComplete="name"
            />
          </div>
          <div>
            <label htmlFor="lead-email" className="sr-only">
              Votre email
            </label>
            <input
              id="lead-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Votre email"
              className={FIELD_CLASS}
              autoComplete="email"
            />
          </div>
          <div>
            <label htmlFor="lead-phone" className="sr-only">
              Votre téléphone (optionnel)
            </label>
            <input
              id="lead-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Votre téléphone (optionnel)"
              className={FIELD_CLASS}
              autoComplete="tel"
            />
          </div>
          {leadStatus === 'error' && leadError && (
            <p role="alert" className="text-sm text-[var(--color-danger)]">
              {leadError}
            </p>
          )}
          <Btn
            type="submit"
            variant="gold"
            size="md"
            fullWidth
            loading={leadStatus === 'submitting'}
            disabled={!leadValid}
          >
            Recevoir mon rapport détaillé
          </Btn>
        </form>
      )}

      {/* ── Succès lead ── */}
      {leadStatus === 'success' && (
        <div
          data-testid="lead-success"
          className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border-default)] text-center"
          style={{ background: 'var(--color-gold-light)' }}
        >
          <div className="flex items-center justify-center gap-2 mb-1">
            <Check className="w-4 h-4" style={{ color: 'var(--color-gold)' }} />
            <span className="text-sm font-semibold" style={{ color: 'var(--color-gold)' }}>
              Demande enregistrée
            </span>
          </div>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Un expert ImmoVision vous recontactera très prochainement avec votre rapport détaillé.
          </p>
        </div>
      )}
    </div>
  );
}
