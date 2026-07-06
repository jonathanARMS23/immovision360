import { Injectable, Logger } from '@nestjs/common';
import { ListingType } from '@prisma/client';
import { AiService } from './ai.service';

/**
 * Parsing NLP d'une requête de recherche libre → filtres structurés (Epic B2).
 *
 * Exemple : « 3 pièces Paris 75011 avec terrasse < 500k »
 *   → { city: 'Paris', rooms: 3, priceMax: 500000, features: ['terrace'],
 *       postalCode: '75011', type: undefined, source: 'heuristic' }
 *
 * Principe (identique à B5) : le PARSER HEURISTIQUE déterministe est la source
 * fiable et vérifiable (regex + petit gazetteer de villes FR). Ollama n'intervient
 * QUE pour compléter les champs que l'heuristique n'a pas trouvés (typiquement une
 * ville hors gazetteer) ; s'il est injoignable ou renvoie un JSON invalide, on
 * garde le résultat heuristique. Ollama ne peut jamais écraser une valeur déjà
 * extraite de façon déterministe.
 */

/** Mots-clés d'équipement → clé `features` du modèle Listing. */
const FEATURE_KEYWORDS: Record<string, string[]> = {
  parking: ['parking', 'garage', 'box'],
  cellar: ['cave'],
  balcony: ['balcon'],
  terrace: ['terrasse'],
  pool: ['piscine'],
  elevator: ['ascenseur'],
};

/**
 * Gazetteer léger et NON exhaustif des principales villes FR. Utilisé pour une
 * détection déterministe ; les villes absentes sont récupérées via Ollama
 * (fallback), sinon restent dans le texte libre résiduel.
 */
const KNOWN_CITIES = [
  'Paris',
  'Lyon',
  'Marseille',
  'Toulouse',
  'Nice',
  'Nantes',
  'Montpellier',
  'Strasbourg',
  'Bordeaux',
  'Lille',
  'Rennes',
  'Reims',
  'Le Havre',
  'Toulon',
  'Grenoble',
  'Dijon',
  'Angers',
  'Nîmes',
  'Villeurbanne',
  'Cannes',
  'Aix-en-Provence',
  'Biarritz',
  'Deauville',
  'Annecy',
  'Chamonix',
  'Versailles',
  'Neuilly-sur-Seine',
  'Boulogne-Billancourt',
  'Saint-Tropez',
];

/** Mots génériques exclus du texte résiduel (bruit immobilier). */
const STOPWORDS = new Set([
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'un',
  'une',
  'et',
  'a',
  'à',
  'au',
  'aux',
  'en',
  'dans',
  'pour',
  'sur',
  'avec',
  'sans',
  'proche',
  'pres',
  'près',
  'quartier',
  'appartement',
  'appart',
  'appartements',
  'maison',
  'maisons',
  'bien',
  'biens',
  'recherche',
  'cherche',
  'je',
  'veux',
  'voudrais',
  'souhaite',
  'louer',
  'acheter',
  'vente',
  'location',
  'achat',
  'moins',
  'plus',
  'max',
  'maximum',
  'min',
  'minimum',
  'budget',
  'environ',
  'pieces',
  'pièces',
  'piece',
  'pièce',
  'chambre',
  'chambres',
]);

const MAX_ROOMS = 50;

export interface ParsedSearchQuery {
  city?: string;
  rooms?: number;
  priceMax?: number;
  priceMin?: number;
  surfaceMin?: number;
  type?: ListingType;
  postalCode?: string;
  features: string[];
  /** Texte résiduel non interprété (utilisé pour la recherche substring). */
  freeText: string;
  /** Provenance de l'interprétation. */
  source: 'heuristic' | 'heuristic+ollama';
}

interface OllamaParsed {
  city?: unknown;
  rooms?: unknown;
  priceMax?: unknown;
  type?: unknown;
  features?: unknown;
}

@Injectable()
export class NlpSearchService {
  private readonly logger = new Logger(NlpSearchService.name);

  constructor(private readonly ai: AiService) {}

  async parse(query: string): Promise<ParsedSearchQuery> {
    const base = this.parseHeuristic(query);

    // Ollama ne complète QUE si l'heuristique n'a pas trouvé de ville (le cas le
    // plus fréquent d'échec du gazetteer). Champs numériques déjà fiables via regex.
    if (base.city || !query.trim()) {
      return base;
    }
    return this.enrichWithOllama(query, base);
  }

  // ── Parsing heuristique déterministe ────────────────────────────────────────
  parseHeuristic(query: string): ParsedSearchQuery {
    const result: ParsedSearchQuery = {
      features: [],
      freeText: '',
      source: 'heuristic',
    };
    if (!query || !query.trim()) {
      return result;
    }

    const normalized = this.stripAccents(query.toLowerCase());
    let working = ` ${normalized} `;

    // 1. Surface (m²) — marqueur "m2"/"m²" obligatoire pour ne pas capturer le
    // "m" d'un montant en millions (ex. "1.5m").
    const surfaceMatch = working.match(/(\d+)\s*m\s*(?:2|²)\b/);
    if (surfaceMatch) {
      result.surfaceMin = Number(surfaceMatch[1]);
      working = working.replace(surfaceMatch[0], ' ');
    }

    // 2. Nombre de pièces (pièces / T3 / F3 / studio / chambres).
    const rooms = this.extractRooms(working);
    if (rooms.value !== undefined) {
      result.rooms = rooms.value;
      for (const raw of rooms.matched) working = working.replace(raw, ' ');
    }

    // 3. Code postal (5 chiffres) — retiré avant l'extraction de prix.
    const postalMatch = working.match(/\b(\d{5})\b/);
    if (postalMatch) {
      result.postalCode = postalMatch[1];
      working = working.replace(postalMatch[0], ' ');
    }

    // 4. Montant → priceMax (défaut) ou priceMin selon le contexte.
    const price = this.extractPrice(working);
    if (price) {
      if (price.direction === 'min') result.priceMin = price.value;
      else result.priceMax = price.value;
      working = working.replace(price.raw, ' ');
    }

    // 5. Équipements.
    for (const [key, keywords] of Object.entries(FEATURE_KEYWORDS)) {
      if (keywords.some((k) => working.includes(this.stripAccents(k)))) {
        result.features.push(key);
        for (const k of keywords) {
          working = working.replaceAll(this.stripAccents(k), ' ');
        }
      }
    }

    // 6. Type (vente / location).
    const type = this.extractType(normalized);
    if (type) result.type = type;

    // 7. Ville via gazetteer (sur la requête d'origine normalisée).
    const city = this.extractCity(normalized);
    if (city) {
      result.city = city;
      working = working.replace(this.stripAccents(city.toLowerCase()), ' ');
    }

    // 8. Texte résiduel (mots signifiants restants).
    result.freeText = working
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 1 && !STOPWORDS.has(t) && !/^\d+$/.test(t))
      .join(' ')
      .trim();

    return result;
  }

  // ── Enrichissement Ollama (optionnel, fallback si down) ──────────────────────
  private async enrichWithOllama(
    query: string,
    base: ParsedSearchQuery,
  ): Promise<ParsedSearchQuery> {
    const prompt = `Tu extrais des filtres immobiliers d'une requête en français.
Requête : "${query}"
Retourne UNIQUEMENT un objet JSON valide, sans texte autour, au format :
{"city": string|null, "rooms": number|null, "priceMax": number|null, "type": "SALE"|"RENT"|null, "features": string[]}
Les features possibles : parking, cellar, balcony, terrace, pool, elevator.
N'invente rien : mets null si l'information n'est pas présente.`;

    try {
      const { response } = await this.ai.chat({ message: prompt });
      const parsed = this.extractJsonObject(response);
      if (!parsed) {
        this.logger.warn(
          'nlp-search: JSON Ollama invalide, fallback heuristique',
        );
        return base;
      }
      return this.mergeOllama(base, parsed);
    } catch (err) {
      this.logger.warn(
        `nlp-search: Ollama injoignable (${(err as Error).message}), fallback heuristique`,
      );
      return base;
    }
  }

  /** Fusion : Ollama ne remplit QUE les champs absents du résultat heuristique. */
  private mergeOllama(
    base: ParsedSearchQuery,
    ai: OllamaParsed,
  ): ParsedSearchQuery {
    const merged: ParsedSearchQuery = { ...base, source: 'heuristic+ollama' };

    if (
      merged.city === undefined &&
      typeof ai.city === 'string' &&
      ai.city.trim()
    ) {
      merged.city = ai.city.trim();
    }
    if (merged.rooms === undefined && this.isPositiveInt(ai.rooms)) {
      merged.rooms = Math.min(ai.rooms, MAX_ROOMS);
    }
    if (merged.priceMax === undefined && this.isPositiveNumber(ai.priceMax)) {
      merged.priceMax = ai.priceMax;
    }
    if (
      merged.type === undefined &&
      (ai.type === 'SALE' || ai.type === 'RENT')
    ) {
      merged.type = ai.type;
    }
    if (Array.isArray(ai.features)) {
      for (const f of ai.features) {
        if (
          typeof f === 'string' &&
          f in FEATURE_KEYWORDS &&
          !merged.features.includes(f)
        ) {
          merged.features.push(f);
        }
      }
    }
    return merged;
  }

  // ── Helpers d'extraction ─────────────────────────────────────────────────────
  private extractRooms(working: string): {
    value?: number;
    matched: string[];
  } {
    const matched: string[] = [];
    // studio → 1 pièce
    if (/\bstudio\b/.test(working)) {
      const m = working.match(/\bstudio\b/);
      if (m) matched.push(m[0]);
      return { value: 1, matched };
    }
    // "3 pieces", "3 chambres", "T3", "F3"
    const patterns = [/(\d+)\s*(?:pieces?|chambres?)/, /\b[tf]\s?(\d+)\b/];
    for (const re of patterns) {
      const m = working.match(re);
      if (m) {
        const value = Number(m[1]);
        if (value > 0 && value <= MAX_ROOMS) {
          matched.push(m[0]);
          return { value, matched };
        }
      }
    }
    return { matched };
  }

  private extractPrice(
    working: string,
  ): { value: number; raw: string; direction: 'min' | 'max' } | null {
    // Capture : groupes de milliers (1 200 000 / 1.200.000) OU nombre + suffixe k/m.
    const re =
      /(\d{1,3}(?:[ .]\d{3})+|\d+(?:[.,]\d+)?)\s*(k|m|k€|m€|€|eur|euros)?/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(working)) !== null) {
      const rawNumber = match[1];
      const suffix = (match[2] ?? '').toLowerCase();
      // Ignore les petits nombres nus sans indice monétaire (ex. reliquats).
      const isGrouped = /[ .]/.test(rawNumber) && /\d{3}/.test(rawNumber);
      const hasSuffix = suffix.length > 0;
      if (!isGrouped && !hasSuffix) continue;

      let value: number;
      if (isGrouped) {
        value = Number(rawNumber.replace(/[ .]/g, ''));
      } else {
        value = Number(rawNumber.replace(',', '.'));
      }
      if (suffix.startsWith('k')) value *= 1_000;
      else if (suffix.startsWith('m')) value *= 1_000_000;

      if (!Number.isFinite(value) || value <= 0) continue;

      // Direction : min si contexte "à partir de / minimum / au moins / >".
      const before = working.slice(0, match.index);
      const direction =
        /(a partir(?: de)?|apartir|minimum|\bmin\b|au moins|>)\s*$/.test(
          before.trim().slice(-20),
        )
          ? 'min'
          : 'max';

      return { value, raw: match[0], direction };
    }
    return null;
  }

  private extractType(normalized: string): ListingType | undefined {
    if (/(location|a louer|louer|loyer|\/mois)/.test(normalized)) {
      return ListingType.RENT;
    }
    if (/(vente|a vendre|acheter|achat)/.test(normalized)) {
      return ListingType.SALE;
    }
    return undefined;
  }

  private extractCity(normalized: string): string | undefined {
    for (const city of KNOWN_CITIES) {
      const needle = this.stripAccents(city.toLowerCase());
      // Bord de mot pour éviter les faux positifs.
      const re = new RegExp(`(^|[^a-z])${this.escapeRegExp(needle)}([^a-z]|$)`);
      if (re.test(normalized)) return city;
    }
    return undefined;
  }

  private extractJsonObject(text: string): OllamaParsed | null {
    const start = text.indexOf('{');
    if (start === -1) return null;
    let depth = 0;
    let end = -1;
    for (let i = start; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) return null;
    try {
      const parsed: unknown = JSON.parse(text.slice(start, end + 1));
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // ignore
    }
    return null;
  }

  private stripAccents(s: string): string {
    return s.normalize('NFD').replace(/\p{Diacritic}/gu, '');
  }

  private escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
  }

  private isPositiveInt(v: unknown): v is number {
    return typeof v === 'number' && Number.isInteger(v) && v > 0;
  }

  private isPositiveNumber(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v) && v > 0;
  }
}
