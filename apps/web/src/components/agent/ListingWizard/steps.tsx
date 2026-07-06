'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Home, Building2, MapPin, Upload, X, ArrowUp, ArrowDown, Sparkles, Loader2, Check,
} from 'lucide-react';
import { MapboxListingsMap } from '@/components/map/MapboxListingsMap';
import { cn, formatPrice, formatPriceM2 } from '@/lib/utils';
import { agentApi, estimateApi, type AdHocEstimate } from '@/lib/api';
import { geocodeAddress, type GeocodeResult } from '@/lib/geocode';
import {
  type DpeRating,
  type WizardData,
} from './types';

export interface StepProps {
  data: WizardData;
  update: (patch: Partial<WizardData>) => void;
}

const NUMBER_FIELD_CLASS =
  'w-full px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] text-sm';

// ── Step 1 — transaction ────────────────────────────
export function StepTransaction({ data, update }: StepProps) {
  const options: { value: WizardData['type']; label: string; icon: React.ReactNode }[] = [
    { value: 'SALE', label: 'Vente', icon: <Home className="w-6 h-6" /> },
    { value: 'RENT', label: 'Location', icon: <Building2 className="w-6 h-6" /> },
  ];
  return (
    <div className="grid grid-cols-2 gap-4">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => update({ type: o.value })}
          aria-pressed={data.type === o.value}
          className={cn(
            'flex flex-col items-center gap-2 p-6 rounded-[var(--radius-lg)] border-2 transition-colors cursor-pointer',
            data.type === o.value
              ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)]/5 text-[var(--color-accent-primary)]'
              : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)]/50'
          )}
        >
          {o.icon}
          <span className="font-semibold">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

// ── Step 2 — location ───────────────────────────────
export function StepLocation({ data, update }: StepProps) {
  const [geoResults, setGeoResults] = useState<GeocodeResult[]>([]);
  const [geoSearching, setGeoSearching] = useState(false);

  const q = data.address.trim();
  const tooShort = q.length < 3;

  useEffect(() => {
    // Rien (et aucun setState synchrone) si la requête est trop courte : le
    // résultat est masqué via les valeurs dérivées ci-dessous.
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

  // Masque les résultats obsolètes quand l'adresse est trop courte, sans
  // réinitialiser l'état dans l'effet.
  const results = tooShort ? [] : geoResults;
  const searching = tooShort ? false : geoSearching;

  const select = (r: GeocodeResult) => {
    update({ address: r.placeName, city: r.city, district: r.district, lat: r.lat, lng: r.lng });
    setGeoResults([]);
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Adresse</label>
        <input
          type="text"
          value={data.address}
          onChange={(e) => update({ address: e.target.value })}
          placeholder="12 rue de Rivoli, Paris"
          className={NUMBER_FIELD_CLASS}
          aria-label="Adresse"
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
                  onClick={() => select(r)}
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

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Ville</label>
          <input
            type="text"
            value={data.city}
            onChange={(e) => update({ city: e.target.value })}
            className={NUMBER_FIELD_CLASS}
            aria-label="Ville"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Quartier</label>
          <input
            type="text"
            value={data.district}
            onChange={(e) => update({ district: e.target.value })}
            className={NUMBER_FIELD_CLASS}
            aria-label="Quartier"
          />
        </div>
      </div>

      {data.lat != null && data.lng != null && (
        <div className="h-56 rounded-[var(--radius-lg)] overflow-hidden">
          <MapboxListingsMap
            height="100%"
            listings={[
              {
                id: 'draft',
                lat: data.lat,
                lng: data.lng,
                title: data.title || 'Nouveau bien',
                price: data.price,
                city: data.city,
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}

// ── Step 3 — characteristics ────────────────────────
const DPE_OPTIONS: DpeRating[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const EQUIPMENTS: { key: keyof WizardData; label: string }[] = [
  { key: 'parking', label: 'Parking' },
  { key: 'cellar', label: 'Cave' },
  { key: 'balcony', label: 'Balcon' },
  { key: 'terrace', label: 'Terrasse' },
  { key: 'pool', label: 'Piscine' },
  { key: 'elevator', label: 'Ascenseur' },
];

export function StepCharacteristics({ data, update }: StepProps) {
  const numberField = (
    key: 'surface' | 'rooms' | 'bedrooms' | 'bathrooms',
    label: string,
    min = 0,
  ) => (
    <div>
      <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">{label}</label>
      <input
        type="number"
        min={min}
        value={data[key] || ''}
        onChange={(e) => update({ [key]: Number(e.target.value) } as Partial<WizardData>)}
        className={NUMBER_FIELD_CLASS}
        aria-label={label}
      />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {numberField('surface', 'Surface (m²)', 1)}
        {numberField('rooms', 'Pièces', 1)}
        {numberField('bedrooms', 'Chambres')}
        {numberField('bathrooms', 'SdB')}
      </div>

      <div>
        <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">DPE</label>
        <select
          value={data.dpe}
          onChange={(e) => update({ dpe: e.target.value as DpeRating })}
          className={NUMBER_FIELD_CLASS}
          aria-label="DPE"
        >
          {DPE_OPTIONS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <div>
        <p className="text-sm font-medium text-[var(--color-text-secondary)] mb-2">Équipements</p>
        <div className="flex flex-wrap gap-2">
          {EQUIPMENTS.map((eq) => {
            const active = Boolean(data[eq.key]);
            return (
              <button
                key={eq.key}
                type="button"
                onClick={() => update({ [eq.key]: !active } as Partial<WizardData>)}
                aria-pressed={active}
                className={cn(
                  'px-3 py-1.5 rounded-full text-sm border transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--color-accent-primary)] text-white border-transparent'
                    : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
                )}
              >
                {eq.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Step 4 — photos ─────────────────────────────────
export function StepPhotos({ data, update }: StepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const urls = await agentApi.uploadPhotos(Array.from(files));
      update({ photos: [...data.photos, ...urls] });
    } catch {
      setError('Échec de l’envoi des photos. Réessayez.');
    } finally {
      setUploading(false);
    }
  };

  const move = (index: number, dir: -1 | 1) => {
    const next = [...data.photos];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update({ photos: next });
  };

  const remove = (index: number) => {
    update({ photos: data.photos.filter((_, i) => i !== index) });
  };

  return (
    <div className="space-y-4">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFiles(e.dataTransfer.files);
        }}
        data-testid="photo-dropzone"
        className="flex flex-col items-center justify-center gap-2 p-8 rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--color-border-default)] text-[var(--color-text-tertiary)] cursor-pointer hover:border-[var(--color-accent-primary)]/50 transition-colors"
      >
        {uploading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
        <span className="text-sm">Glissez-déposez vos photos ou cliquez pour parcourir</span>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          aria-label="Ajouter des photos"
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </div>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {data.photos.length > 0 && (
        <ul data-testid="photo-list" className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {data.photos.map((url, i) => (
            <li
              key={`${url}-${i}`}
              className="relative rounded-[var(--radius-md)] overflow-hidden border border-[var(--color-border-default)] group"
            >
              <div
                className="h-24 bg-cover bg-center bg-[var(--color-surface-subtle)]"
                style={{ backgroundImage: `url(${url})` }}
                aria-label={`Photo ${i + 1}`}
              />
              {i === 0 && (
                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--color-accent-primary)] text-white">
                  Principale
                </span>
              )}
              <div className="absolute top-1 right-1 flex gap-1">
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={`Monter la photo ${i + 1}`}
                  className="p-1 rounded bg-black/50 text-white disabled:opacity-30"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === data.photos.length - 1}
                  aria-label={`Descendre la photo ${i + 1}`}
                  className="p-1 rounded bg-black/50 text-white disabled:opacity-30"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  aria-label={`Supprimer la photo ${i + 1}`}
                  className="p-1 rounded bg-black/50 text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Step 5 — price + indicative estimate ────────────
export function StepPrice({ data, update }: StepProps) {
  // Estimation réelle via l'endpoint public E1 (`POST /ai/estimate`), remplace
  // l'ancienne heuristique client. `estimateData === null` après résolution
  // (estimateKey === key) signale une erreur/indisponibilité — pas de fourchette
  // inventée (règle « aucune fausse donnée »).
  const [estimateData, setEstimateData] = useState<AdHocEstimate | null>(null);
  // Clé des entrées ayant produit l'estimation ; permet de DÉRIVER `loading` et
  // `estimate` sans setState synchrone dans l'effet (un changement d'entrée
  // repasse automatiquement en chargement).
  const [estimateKey, setEstimateKey] = useState<string | null>(null);

  const valid = data.city.trim().length > 0 && data.surface > 0;
  const key = valid ? `${data.city.trim()}|${data.surface}|${data.rooms}|${data.type}` : '';

  useEffect(() => {
    if (!valid) return;
    let active = true;
    estimateApi
      .estimate({
        city: data.city.trim(),
        type: data.type,
        surface: data.surface,
        rooms: data.rooms > 0 ? data.rooms : undefined,
      })
      .then((res) => {
        if (!active) return;
        setEstimateData(res);
        setEstimateKey(key);
      })
      .catch(() => {
        if (!active) return;
        setEstimateData(null);
        setEstimateKey(key);
      });
    return () => {
      active = false;
    };
  }, [valid, key, data.city, data.surface, data.rooms, data.type]);

  const loading = valid && estimateKey !== key;
  const resolved = valid && estimateKey === key;
  const estimate = resolved ? estimateData : null;
  const failed = resolved && estimateData === null;
  const insufficient = estimate?.basedOn === 'insufficient';

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
          Prix {data.type === 'RENT' ? '(€/mois)' : '(€)'}
        </label>
        <input
          type="number"
          min={0}
          value={data.price || ''}
          onChange={(e) => update({ price: Number(e.target.value) })}
          className={NUMBER_FIELD_CLASS}
          aria-label="Prix"
        />
      </div>

      {loading && <p className="text-xs text-[var(--color-text-tertiary)]">Calcul de l’estimation…</p>}

      {failed && (
        <p data-testid="estimate-unavailable" className="text-xs text-[var(--color-text-tertiary)]">
          Estimation indisponible pour le moment.
        </p>
      )}

      {estimate && insufficient && (
        <div
          data-testid="indicative-estimate-insufficient"
          className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)]"
          style={{ background: 'var(--color-bg-elevated)' }}
        >
          <p className="text-sm text-[var(--color-text-secondary)]">
            Pas assez de biens comparables sur {data.city.trim()} pour une estimation fiable —
            saisissez le prix manuellement.
          </p>
        </div>
      )}

      {estimate && !insufficient && (
        <div
          data-testid="indicative-estimate"
          className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)]"
          style={{ background: 'var(--color-bg-elevated)' }}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--color-gold)' }} />
            <span className="text-sm font-semibold text-[var(--color-text-primary)]">
              Estimation indicative
            </span>
          </div>
          <p className="text-lg font-bold text-[var(--color-text-primary)]">
            {formatPrice(estimate.estimate.low, data.type)} – {formatPrice(estimate.estimate.high, data.type)}
          </p>
          <p className="text-xs text-[var(--color-text-tertiary)]">
            ≈ {formatPriceM2(estimate.pricePerM2)}
            {estimate.comparablesCount > 0
              ? ` · sur ${estimate.comparablesCount} bien${estimate.comparablesCount > 1 ? 's' : ''} comparable${estimate.comparablesCount > 1 ? 's' : ''}`
              : ' · basé sur les prix du quartier'}{' '}
            · indicatif, non contractuel
          </p>
          <button
            type="button"
            onClick={() => update({ price: estimate.estimate.mid })}
            className="mt-2 text-sm font-medium text-[var(--color-accent-primary)] hover:underline cursor-pointer"
          >
            Utiliser {formatPrice(estimate.estimate.mid, data.type)}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Step 6 — review ─────────────────────────────────
export function StepReview({ data, update }: StepProps) {
  const rows: { label: string; value: string }[] = [
    { label: 'Type', value: data.type === 'RENT' ? 'Location' : 'Vente' },
    { label: 'Ville', value: data.city || '—' },
    { label: 'Surface', value: data.surface ? `${data.surface} m²` : '—' },
    { label: 'Pièces', value: data.rooms ? String(data.rooms) : '—' },
    { label: 'DPE', value: data.dpe },
    { label: 'Photos', value: String(data.photos.length) },
    { label: 'Prix', value: data.price ? formatPrice(data.price, data.type) : '—' },
  ];

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Titre</label>
        <input
          type="text"
          value={data.title}
          onChange={(e) => update({ title: e.target.value })}
          placeholder="Appartement lumineux 4 pièces — Paris 8e"
          className={NUMBER_FIELD_CLASS}
          aria-label="Titre"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Description</label>
        <textarea
          value={data.description}
          onChange={(e) => update({ description: e.target.value })}
          rows={4}
          className={NUMBER_FIELD_CLASS}
          aria-label="Description"
        />
      </div>

      <dl className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] divide-y divide-[var(--color-border-default)]">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between px-3 py-2 text-sm">
            <dt className="text-[var(--color-text-tertiary)]">{r.label}</dt>
            <dd className="font-medium text-[var(--color-text-primary)] flex items-center gap-1">
              {r.value}
              {r.label === 'Prix' && data.price > 0 && <Check className="w-3.5 h-3.5 text-emerald-500" />}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
