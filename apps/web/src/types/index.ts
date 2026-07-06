export interface Listing {
  id: string;
  title: string;
  price: number;
  priceM2: number;
  city: string;
  surface: number;
  rooms: number;
  beds: number;
  dpe: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
  score: number;
  type: 'Vente' | 'Location';
  badge: string;
  lat: number;
  lng: number;
  images?: string[];
  description?: string;
  floor?: number;
  exposition?: string;
  parking?: boolean;
  cave?: boolean;
  year?: number;
  // Champs API supplémentaires
  status?: string;
  bedrooms?: number;
  aiScore?: number;
  agent?: AgentInfo;
}

/** Agent (owner) enrichi affiché sur la fiche annonce — Epic B8. */
export interface AgentInfo {
  name: string;
  avatarUrl?: string;
  agencyName?: string;
  /** Badge "vérifié" (pro certifié). */
  isVerified: boolean;
  /** Note moyenne /5. `undefined` = pas encore de note (étoile masquée). */
  rating?: number;
  reviewCount: number;
  /** Nombre de ventes réalisées. */
  salesCount: number;
  /** Délai de réponse moyen en minutes. `undefined` = pas encore de donnée. */
  avgResponseMinutes?: number;
}

export interface Deal {
  id: string;
  title: string;
  type: 'Résidentiel' | 'Commercial' | 'Bureau' | 'Mixte' | string;
  irr: number;
  moic: number;
  duration: number;
  ticket: number;
  raised: number;
  total: number;
  promoteur: string;
  status: 'Ouvert' | 'Derniers tickets' | 'Fermé' | 'En cours' | string;
  // Champs API supplémentaires
  aiScore?: number;
  images?: string[];
  description?: string;
  minTicket?: number;
  raisedAmount?: number;
  targetAmount?: number;
  expectedIrr?: number;
  expectedMoic?: number;
  durationMonths?: number;
  aiDealScore?: number;
  locationScore?: number | null;
  valuationScore?: number | null;
  promoterScore?: number | null;
  marketRiskScore?: number | null;
  maxTicket?: number;
  createdAt?: string;
  documents?: { id: string; name: string; type: string; url: string; isPublic: boolean }[];
  investments?: { amount: number }[];
}

export interface Investment {
  id: string;
  dealTitle: string;
  type: string;
  invested: number;
  currentValue: number;
  irr: number;
  moic: number;
  status: 'Actif' | 'Distribué' | 'Liquidé';
  date: string;
  distributions: number;
  // Champs API supplémentaires
  dealId?: string;
  amount?: number;
  nav?: number;
  deal?: Deal;
}

export interface KPI {
  label: string;
  value: string;
  delta: string;
  positive: boolean;
  icon: string;
}

export interface POI {
  name: string;
  distance: string;
  rating?: number;
  type: string;
}

export interface NavEvent {
  id: string;
  date: string;
  title: string;
  type: 'ag' | 'appel' | 'distribution' | 'rapport';
  amount?: string;
}

export type ViewMode = 'split' | 'list' | 'map';
export type SortOption = 'relevance' | 'price-asc' | 'price-desc' | 'surface' | 'score';

export interface SearchFilters {
  query: string;
  transactionType: 'all' | 'Vente' | 'Location';
  priceMax: number;
  surfaceMin: number;
  roomsMin: number;
  sort: SortOption;
}

/**
 * Résultat du parsing NLP d'une requête libre (endpoint `GET /search/parse`).
 * Miroir du `ParsedSearchQuery` backend (voir
 * `docs/features/b2-nlp-search-parsing-backend.md`).
 */
export interface ParsedSearchQuery {
  city?: string;
  rooms?: number;
  priceMax?: number;
  priceMin?: number;
  surfaceMin?: number;
  type?: 'SALE' | 'RENT';
  postalCode?: string;
  features: string[];
  freeText: string;
  source: 'heuristic' | 'heuristic+ollama';
}
