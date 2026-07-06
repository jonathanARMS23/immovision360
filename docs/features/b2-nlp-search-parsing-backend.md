# B2 — Recherche NLP → filtres structurés (backend)

## Contexte
ROADMAP #10 / `IMPLEMENTATION_STRATEGY.md` (Epic B2) demandent que la barre de
recherche libre soit traduite en filtres structurés (« NLP search »). Jusqu'ici
`GET /search?q=` faisait uniquement une recherche substring (OR de `contains` sur
titre/description/ville/quartier/badge). Une requête comme
« 3 pièces Paris 75011 avec terrasse < 500k » ne posait donc aucun filtre réel
(prix, pièces, équipement) : elle cherchait juste ces mots dans le texte.

Cette tâche couvre **le backend uniquement**. Le frontend (chips de filtres,
réécriture de la barre) suivra dans une tâche séparée ; B2 n'est donc PAS coché
dans ROADMAP/IMPLEMENTATION_STRATEGY.

## Ce qui a changé
Fichiers créés :
- `apps/api/src/ai/nlp-search.service.ts` — `NlpSearchService.parse(q)` : requête
  libre → `ParsedSearchQuery`.
- `apps/api/src/ai/nlp-search.service.spec.ts` — 17 specs unitaires (parser).
- `apps/api/src/search/search.service.spec.ts` — 5 specs unitaires (construction du `where`).
- `apps/api/test/search-nlp.e2e-spec.ts` — 4 specs e2e (DB réelle, sans Ollama).

Fichiers modifiés :
- `apps/api/src/ai/ai.module.ts` — déclare/exporte `NlpSearchService`.
- `apps/api/src/search/search.module.ts` — importe `AiModule`.
- `apps/api/src/search/search.service.ts` — utilise le parser pour bâtir un
  `where` structuré ; **fallback substring intégral** si aucun signal structuré.
- `apps/api/src/search/search.controller.ts` — nouvel endpoint `GET /search/parse`.

## Endpoints
### `GET /search?q=…` (inchangé en surface, enrichi)
Réponse (clés existantes préservées + `filters` ajoutée) :
```jsonc
{
  "listings": [ … ],
  "deals": [ … ],
  "query": "3 pièces Paris terrasse < 500k",
  "total": 4,
  "filters": {                       // ← nouveau : filtres extraits
    "city": "Paris", "rooms": 3, "priceMax": 500000,
    "features": ["terrace"], "freeText": "", "source": "heuristic"
  }
}
```

### `GET /search/parse?q=…` (nouveau)
Retourne uniquement le `ParsedSearchQuery` (pas de requête DB) — pratique pour
afficher les chips de filtres côté frontend avant de lancer la recherche.

## `ParsedSearchQuery`
```ts
{
  city?: string;
  rooms?: number;
  priceMax?: number;
  priceMin?: number;
  surfaceMin?: number;
  type?: 'SALE' | 'RENT';
  postalCode?: string;
  features: string[];      // clés du champ Json Listing.features
  freeText: string;        // texte résiduel non interprété (→ substring)
  source: 'heuristic' | 'heuristic+ollama';
}
```

## Heuristiques de parsing (déterministes, documentées dans le code)
- **Prix** : nombres groupés (`500 000`, `1.200.000`) ou suffixés (`450k`,
  `1.5m`). `k` → ×1 000, `m` → ×1 000 000. Direction `priceMax` par défaut ;
  `priceMin` si contexte « à partir de / minimum / au moins / > ».
- **Pièces** : `3 pièces`, `3 chambres`, `T3`, `F3`, `studio` (=1). Extrait avant
  le prix pour ne pas confondre les nombres.
- **Surface** : `80 m2` / `80 m²` (marqueur `2`/`²` obligatoire pour ne pas
  capturer le `m` de « 1.5m »).
- **Équipements** (→ clé `features`) : parking/garage/box→`parking`, cave→`cellar`,
  balcon→`balcony`, terrasse→`terrace`, piscine→`pool`, ascenseur→`elevator`.
- **Type** : location/à louer/loyer→`RENT` ; vente/acheter/achat→`SALE`.
- **Code postal** : `\b\d{5}\b` → `postalCode` (pas de colonne dédiée en base →
  utilisé comme terme substring sur district/adresse/titre).
- **Ville** : petit **gazetteer FR non exhaustif** (~30 grandes villes, gère les
  villes composées type « Aix-en-Provence »), matching accent-insensible avec
  bord de mot (pas de faux positif « nicely »→« Nice »).
- **Texte résiduel** : mots signifiants restants (hors stopwords immobiliers,
  hors nombres) → recherche substring.

## Rôle d'Ollama (optionnel, fallback comme B5)
Ollama n'est appelé **que** si l'heuristique n'a trouvé **aucune ville** (cas le
plus fréquent d'échec du gazetteer). Il renvoie un JSON strict et **complète
uniquement les champs manquants** — il n'écrase jamais une valeur extraite de
façon déterministe. S'il est injoignable ou renvoie un JSON invalide → on garde
le résultat heuristique (`source: 'heuristic'`). Sinon `source: 'heuristic+ollama'`.

## Intégration recherche (zéro régression)
- Si le parsing produit **au moins un filtre structuré** → `where` structuré
  (`city contains`, `rooms gte`, `price lte/gte`, `surfaceM2 gte`, `type`,
  `features path=true`) + `AND` d'un OR substring sur le texte résiduel/code postal.
- Si **aucun** signal structuré → **exactement l'ancien comportement** (OR
  substring sur titre/description/ville/quartier/badge). Ainsi « penthouse » ou
  « appartement » continuent de fonctionner comme avant.
- Les **deals** conservent la recherche substring historique (pas de champs
  ville/pièces).

## Comment tester
```bash
cd apps/api
npm run test        # unit : nlp-search.service.spec.ts (17) + search.service.spec.ts (5)
npm run test:e2e    # e2e : search-nlp.e2e-spec.ts (4) + search-hotfix (9, non-régression)
# manuel :
curl "http://localhost:3001/search?q=3%20pièces%20Bordeaux%20terrasse%20%3C%20500k" | jq .filters
curl "http://localhost:3001/search/parse?q=studio%20Lyon%20à%20partir%20de%20300k" | jq
```

## Écarts avec les specs / limitations connues
- **Ollama injoignable dans l'env dev/test** (vérifié `curl localhost:11434` →
  down). Le parser heuristique couvre l'essentiel ; Ollama est purement additif
  et testé via mock. En prod avec Ollama actif, `source` peut devenir
  `heuristic+ollama` pour les villes hors gazetteer.
- **Gazetteer non exhaustif** : les petites communes hors liste dépendent
  d'Ollama (sinon la ville reste en texte libre substring).
- **Code postal non filtrant** : pas de colonne postale en base → utilisé comme
  terme substring (district/adresse/titre), pas comme filtre exact.
- **Direction de prix** : heuristique simple (défaut = plafond). Une requête
  ambiguë « autour de 500k » est traitée comme `priceMax`.

## Suite
- Frontend B2 : barre de recherche affichant les chips de filtres (via
  `GET /search/parse`) et réécriture de `/search` (autre agent).
- Enrichissements possibles : fourchette de prix (min+max simultanés dans une
  même requête « entre 300k et 500k »), rayon géographique, gazetteer étendu.
