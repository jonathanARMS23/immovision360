import type { ParsedSearchQuery } from '@/types';

/**
 * Helpers purs pour la recherche NLP (B2 frontend).
 *
 * Le backend (`GET /search` et `GET /search/parse`) est le **parseur unique** :
 * il traduit une requête libre en `ParsedSearchQuery`. Le frontend ne reparse
 * jamais ; il se contente d'afficher les filtres détectés sous forme de chips et
 * de reconstruire une requête textuelle quand l'utilisateur en retire un
 * (`stringifyParsed`), ce qui déclenche un nouveau parse côté serveur.
 */

/** Clé d'un chip retirable. `feature` porte en plus une `value` (clé équipement). */
export type FilterChipKey =
  | 'city'
  | 'postalCode'
  | 'type'
  | 'rooms'
  | 'surfaceMin'
  | 'priceMin'
  | 'priceMax'
  | 'feature';

export interface FilterChip {
  key: FilterChipKey;
  /** Présent uniquement pour les équipements (clé du champ `features`). */
  value?: string;
  label: string;
}

/** Libellés FR des équipements pour l'affichage des chips. */
export const FEATURE_LABELS: Record<string, string> = {
  parking: 'Parking',
  cellar: 'Cave',
  balcony: 'Balcon',
  terrace: 'Terrasse',
  pool: 'Piscine',
  elevator: 'Ascenseur',
};

/** Mots FR réinjectés dans la requête pour reconstruire un équipement. */
export const FEATURE_QUERY_WORDS: Record<string, string> = {
  parking: 'parking',
  cellar: 'cave',
  balcony: 'balcon',
  terrace: 'terrasse',
  pool: 'piscine',
  elevator: 'ascenseur',
};

function formatPriceShort(value: number): string {
  return `${value.toLocaleString('fr-FR')} €`;
}

/** Vrai si au moins un filtre **structuré** a été détecté (hors texte libre). */
export function hasDetectedFilters(parsed: ParsedSearchQuery | null): boolean {
  if (!parsed) return false;
  return Boolean(
    parsed.city ||
      parsed.postalCode ||
      parsed.type ||
      parsed.rooms ||
      parsed.surfaceMin ||
      parsed.priceMin ||
      parsed.priceMax ||
      parsed.features.length > 0
  );
}

/**
 * Transforme un `ParsedSearchQuery` en liste ordonnée de chips affichables.
 * Le texte libre résiduel n'est volontairement pas un chip (ce n'est pas un
 * filtre structuré retirable).
 */
export function parsedToChips(parsed: ParsedSearchQuery | null): FilterChip[] {
  if (!parsed) return [];
  const chips: FilterChip[] = [];

  if (parsed.city) chips.push({ key: 'city', label: parsed.city });
  if (parsed.postalCode) chips.push({ key: 'postalCode', label: parsed.postalCode });
  if (parsed.type) chips.push({ key: 'type', label: parsed.type === 'RENT' ? 'Location' : 'Vente' });
  if (parsed.rooms) chips.push({ key: 'rooms', label: `${parsed.rooms} pièces` });
  if (parsed.surfaceMin) chips.push({ key: 'surfaceMin', label: `≥ ${parsed.surfaceMin} m²` });
  if (parsed.priceMin) chips.push({ key: 'priceMin', label: `≥ ${formatPriceShort(parsed.priceMin)}` });
  if (parsed.priceMax) chips.push({ key: 'priceMax', label: `≤ ${formatPriceShort(parsed.priceMax)}` });
  for (const f of parsed.features) {
    chips.push({ key: 'feature', value: f, label: FEATURE_LABELS[f] ?? f });
  }

  return chips;
}

/**
 * Renvoie une copie de `parsed` sans le filtre ciblé. Pour `feature`, seule la
 * valeur donnée est retirée (les autres équipements sont conservés).
 */
export function omitFilter(
  parsed: ParsedSearchQuery,
  key: FilterChipKey,
  value?: string
): ParsedSearchQuery {
  const next: ParsedSearchQuery = { ...parsed, features: [...parsed.features] };
  switch (key) {
    case 'city':
      delete next.city;
      break;
    case 'postalCode':
      delete next.postalCode;
      break;
    case 'type':
      delete next.type;
      break;
    case 'rooms':
      delete next.rooms;
      break;
    case 'surfaceMin':
      delete next.surfaceMin;
      break;
    case 'priceMin':
      delete next.priceMin;
      break;
    case 'priceMax':
      delete next.priceMax;
      break;
    case 'feature':
      next.features = next.features.filter((f) => f !== value);
      break;
  }
  return next;
}

/**
 * Reconstruit une requête textuelle à partir des filtres structurés + texte
 * libre. Les formulations choisies sont celles que le parseur backend
 * réinterprète de façon déterministe (voir heuristiques B2 backend) :
 * - prix plafond : nombre nu (direction `priceMax` par défaut) ;
 * - prix plancher : préfixe « à partir de » (trigger `priceMin`).
 */
export function stringifyParsed(parsed: ParsedSearchQuery): string {
  const parts: string[] = [];

  if (parsed.city) parts.push(parsed.city);
  if (parsed.postalCode) parts.push(parsed.postalCode);
  if (parsed.type) parts.push(parsed.type === 'RENT' ? 'à louer' : 'à acheter');
  if (parsed.rooms) parts.push(`${parsed.rooms} pièces`);
  if (parsed.surfaceMin) parts.push(`${parsed.surfaceMin} m²`);
  if (parsed.priceMin) parts.push(`à partir de ${parsed.priceMin}`);
  if (parsed.priceMax) parts.push(`${parsed.priceMax}`);
  for (const f of parsed.features) parts.push(FEATURE_QUERY_WORDS[f] ?? f);
  if (parsed.freeText) parts.push(parsed.freeText);

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
