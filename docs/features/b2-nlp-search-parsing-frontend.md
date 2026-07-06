# B2 — Recherche NLP → filtres structurés (frontend)

## Contexte
ROADMAP #10 / `IMPLEMENTATION_STRATEGY.md` (Epic B2). Le backend traduit désormais
une requête libre en filtres structurés (`GET /search?q=` enrichi + `GET /search/parse`,
voir `docs/features/b2-nlp-search-parsing-backend.md`). Cette tâche livre la couche
**frontend** : barre de recherche NLP sur la home et `/search`, feedback visuel des
filtres détectés, et branchement au store pour que `/search` en tienne compte.

## Ce qui a changé

### Nouveaux fichiers
- `lib/nlp-search.ts` — helpers **purs** : `parsedToChips`, `hasDetectedFilters`,
  `omitFilter` (retrait d'un filtre, immuable), `stringifyParsed` (reconstruit une
  requête textuelle réinterprétable par le backend), + tables de libellés/mots FR
  des équipements.
- `hooks/useNlpParse.ts` — appelle `GET /search/parse` en **debounce** (300 ms,
  seuil 2 caractères), ignore les réponses obsolètes, retombe sur `null` en erreur.
- `components/search/DetectedFilterChips.tsx` — badge « Recherche IA activée » +
  chips des filtres détectés, chacun retirable (variante `onDark` pour le hero).
- Tests : `lib/__tests__/nlp-search.test.ts`, `hooks/__tests__/useNlpParse.test.tsx`,
  `components/search/__tests__/DetectedFilterChips.test.tsx`,
  `store/__tests__/app.store.nlp.test.ts`,
  `components/home/__tests__/HeroSection.nlp.test.tsx`.

### Fichiers modifiés
- `types/index.ts` — ajout de l'interface `ParsedSearchQuery` (miroir backend).
- `lib/api.ts` — ajout de `searchApi.parse(q)` (normalise `features`/`freeText`/`source`).
- `store/app.store.ts` — nouvel état `parsedFilters: ParsedSearchQuery | null` +
  action `setParsedFilters`.
- `app/search/page.tsx` — parse la query via `useNlpParse`, injecte dans le store,
  affiche `<DetectedFilterChips>` sous les filtres, retrait d'un chip → requête
  réécrite → re-parse + re-search.
- `components/home/HeroSection.tsx` — chips détectés sous la barre (apparaissent à
  la frappe), **injection de la query dans le store au submit** (voir décision),
  retrait d'un chip met à jour la query locale.

## Décisions techniques
- **Le backend reste le parseur unique.** Le frontend ne réimplémente aucune
  heuristique : il affiche le `ParsedSearchQuery` renvoyé et, au retrait d'un chip,
  reconstruit une requête textuelle (`stringifyParsed`) qui est reparsée côté
  serveur. Zéro duplication de logique NLP, une seule source de vérité.
- **La `query` (chaîne) est l'état pilote ; `parsedFilters` est la couche
  d'affichage/édition.** `/search` déclenche la recherche à partir de
  `searchFilters.query` (le backend applique les filtres extraits) ; les chips
  reflètent ce qui a été détecté. Retirer un chip = modifier la query. Le contrat
  backend (`/search?q=` prend uniquement du texte) impose cette approche plutôt que
  d'envoyer des filtres structurés séparés.
- **Correction d'un bug latent du home.** `HeroSection` poussait vers
  `/search?q=…` alors que la page `/search` ne lit **que** le store (jamais l'URL).
  La recherche depuis la home était donc sans effet. Le submit écrit désormais dans
  `searchFilters` (query + `transactionType` selon l'onglet) avant de naviguer.
- **Debounce + garde de longueur** dans `useNlpParse` pour éviter un appel réseau à
  chaque frappe et les requêtes triviales (< 2 caractères).
- **Espaces insécables** : `toLocaleString('fr-FR')` produit des espaces insécables
  dans les libellés de prix — pris en compte dans les tests (normalisation `\s`).

## Comment tester
```bash
cd apps/web && npm run test   # suite complète verte
#   lib/__tests__/nlp-search.test.ts            (helpers)
#   hooks/__tests__/useNlpParse.test.tsx        (debounce/parse/erreur)
#   components/search/__tests__/DetectedFilterChips.test.tsx (badge/chips/retrait)
#   store/__tests__/app.store.nlp.test.ts       (injection store)
#   components/home/__tests__/HeroSection.nlp.test.tsx (placeholder cyclique + submit)
```
Manuel (API + Ollama optionnel lancés) :
- Home : taper « 3 pièces Bordeaux terrasse < 500k » → chips (Bordeaux, 3 pièces,
  Terrasse, ≤ 500 000 €) + badge sous la barre ; submit → `/search` filtré.
- `/search` : mêmes chips sous les filtres ; retirer « Bordeaux » → la recherche se
  relance sans la ville.

## Écarts avec les specs / limitations connues
- **Fourchette de prix simultanée** (min + max dans une même requête reconstruite)
  reste imparfaite — limitation héritée du parseur backend (documentée côté backend).
- **Ollama** injoignable en dev → `source: 'heuristic'`. Sans impact frontend (les
  chips s'affichent quelle que soit la source).
- **Lint** : `npm run lint` était déjà rouge avant B2 (erreurs préexistantes, dont
  `set-state-in-effect`). `useNlpParse` suit le même pattern d'effet que les hooks
  existants du repo. `npx tsc --noEmit` passe, aucun `any`.

## Suite
- Possible : synchroniser les sliders de `ListingFilters` avec les valeurs détectées
  (prix/pièces/surface) pour une cohérence visuelle totale.
- Possible : exploiter le champ `filters` déjà renvoyé par `GET /search` pour éviter
  le second appel `/search/parse` sur la page résultats.
