# B5 (frontend) — Section « Analyse de marché IA » sur `/listings/[id]`

## Contexte
Volet frontend de B5 (ROADMAP #18 / DesignSpecs §4.5), complémentaire du **backend B5**
(`GET /listings/:id/market-analysis`, voir `docs/features/b5-ai-market-analysis-backend.md`) et du
**widget B6** fair-value (`docs/features/b6-fair-value-widget.md`). Les deux composants consomment le
**même endpoint** mais couvrent des rôles distincts :
- **`FairValueWidget`** (B6) — sidebar : badge verdict + range slider (positionnement du prix).
- **`AIMarketAnalysis`** (B5 frontend) — colonne principale, sous la description : bloc analytique
  complet (sparkline 12 mois, rendement locatif, délai de vente, prix/m² quartier, comparables).

## Ce qui a changé
- **`apps/web/src/components/listings/AIMarketAnalysis.tsx`** (nouveau) :
  - Fetch de l'analyse par `listingId` (`listingsApi.getMarketAnalysis`), états skeleton / prêt /
    masqué (masquage silencieux sur erreur — pas de donnée factice, règle D1/B8).
  - **Sparkline 12 mois** en SVG inline (`buildSparklinePath`, fonction pure exportée + testée),
    avec **disclosure explicite « Estimation illustrative »** (icône + `title`) quand
    `syntheticPriceHistory === true` — l'historique backend est synthétique, on ne le cache pas.
  - **3 métriques** : rendement locatif brut (`grossYieldPct` + loyer mensuel estimé), délai de
    vente moyen (`sellingTime.averageDays`), prix/m² vs quartier (`neighborhood.pricePerM2DeltaPct`
    signé + moyenne quartier).
  - **Comparables** (jusqu'à 3) : titre, secteur, prix/m², prix, écart prix/m² signé.
  - Design system (tokens, dark mode). Sparkline statique (aucune animation) → conforme
    `prefers-reduced-motion` par construction.
- **`apps/web/src/app/listings/[id]/page.tsx`** — montage de `<AIMarketAnalysis>` entre la
  Description et les Points d'intérêt (colonne principale), distinct du `FairValueWidget` de la
  sidebar. Insertion factorisée pour limiter les conflits (B7/B8 touchent aussi ce fichier).
- **`apps/web/src/components/listings/__tests__/AIMarketAnalysis.test.tsx`** (nouveau) — 9 tests.

## Décisions techniques
- **Deux composants séparés** (B5 section + B6 widget) plutôt qu'un bloc unique : rôles UX distincts
  (analyse détaillée vs aide à la décision d'achat en sidebar), placements différents, testables
  indépendamment. Ils partagent les types `MarketAnalysis` et l'appel `getMarketAnalysis`
  (→ 2 requêtes ; voir limitation).
- **Sparkline en SVG maison** (pas de lib de charting) : série simple à 12 points, évite une
  dépendance et reste inline/CSP-friendly ; `viewBox` 100×30 + `vectorEffect="non-scaling-stroke"`.
- **Disclosure du caractère synthétique** portée par ce composant (et pas par B6) : c'est ici
  qu'on affiche l'historique, donc ici qu'on signale sa nature indicative.

## Comment tester
- Automatique : `cd apps/web && npm run test` (suite complète — 106 tests ; 9 pour cette section,
  12 pour le widget B6).
- Manuel : `npm run dev`, ouvrir `/listings/<id>` → sous la description, la section « Analyse de
  marché IA » affiche sparkline (mention « Estimation illustrative »), 3 métriques et comparables. Couper
  l'API → la section disparaît proprement.

## Écarts / limitations connues
- **Deux appels au même endpoint** (widget B6 + section B5) sur la même page. Acceptable
  fonctionnellement (endpoint idempotent, réponse rapide) ; une factorisation possible plus tard :
  un provider/contexte partageant une seule réponse `MarketAnalysis` entre les deux composants.
- **Sparkline synthétique** : dépend du backend (`syntheticPriceHistory`) — à remplacer par un
  historique réel quand la donnée existera (voir doc backend B5).
- Qualité des chiffres = qualité de l'estimation heuristique/Ollama borné du backend.

## Suite
- Optionnel : mutualiser la requête `market-analysis` entre `AIMarketAnalysis` et `FairValueWidget`.
- Réutilisation de `getMarketAnalysis` / `MarketAnalysis` par C3 (assistant publication) et E1
  (`/estimate`).
