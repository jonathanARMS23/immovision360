'use client';

import { useEffect, useState } from 'react';
import { searchApi } from '@/lib/api';
import type { ParsedSearchQuery } from '@/types';

interface UseNlpParseOptions {
  /** Longueur minimale de requête avant d'appeler le parseur. Défaut : 2. */
  minLength?: number;
  /** Anti-rebond en ms avant l'appel réseau. Défaut : 300. */
  debounceMs?: number;
  /** Désactive le parsing (ex. barre non focalisée). Défaut : true. */
  enabled?: boolean;
}

interface UseNlpParseResult {
  parsed: ParsedSearchQuery | null;
  loading: boolean;
}

/**
 * Parse une requête libre via `GET /search/parse` (debounced) pour afficher les
 * chips de filtres détectés. Le parsing est purement additif (feedback UI) : la
 * recherche réelle reste pilotée par la chaîne `query`, reparsée côté serveur.
 *
 * - Requête vide / trop courte → `parsed = null`.
 * - Les réponses obsolètes sont ignorées (garde `cancelled`).
 * - Une erreur réseau retombe silencieusement sur `parsed = null`.
 */
export function useNlpParse(
  query: string,
  { minLength = 2, debounceMs = 300, enabled = true }: UseNlpParseOptions = {}
): UseNlpParseResult {
  const [parsed, setParsed] = useState<ParsedSearchQuery | null>(null);
  const [loading, setLoading] = useState(false);

  const q = query.trim();
  const tooShort = !enabled || q.length < minLength;

  useEffect(() => {
    // Rien à faire (et surtout aucun setState synchrone) quand la requête est
    // trop courte : le résultat est masqué via la valeur dérivée retournée.
    if (tooShort) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      searchApi
        .parse(q)
        .then((result) => {
          if (cancelled) return;
          setParsed(result);
          setLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setParsed(null);
          setLoading(false);
        });
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, tooShort, debounceMs]);

  // Masque tout résultat obsolète quand la requête est trop courte/désactivée,
  // sans avoir à réinitialiser l'état dans l'effet.
  return tooShort ? { parsed: null, loading: false } : { parsed, loading };
}
