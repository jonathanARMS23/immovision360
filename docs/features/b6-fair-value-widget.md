# B6 — Widget estimation IA (fair value)

## Contexte
Épic B6 de `IMPLEMENTATION_STRATEGY.md` (nouveau du mockup Claude Design). Dans la sidebar de
`/listings/[id]`, un badge « juste prix / opportunité / sur-évalué » + un range slider situant le
prix affiché dans la fourchette d'estimation IA. Dépend de B5 (backend `GET /listings/:id/market-analysis`,
livré) qui expose déjà `estimate{low,mid,high,confidence}`, `displayedPrice` et `estimateVerdict`.

## Ce qui a changé
- **`apps/web/src/lib/api.ts`**
  - Types de l'analyse de marché (contrat B5) : `EstimateVerdict` (`under|fair|over`),
    `MarketAnalysisEstimate`, `MarketAnalysisComparable`, `MarketAnalysisRentalYield`,
    `MarketAnalysisSellingTime`, `MarketAnalysisNeighborhood`, `MarketAnalysisPricePoint`,
    `MarketAnalysis`. (Complets → réutilisables par le futur bloc B5 frontend, C3, E1.)
  - `listingsApi.getMarketAnalysis(id)` → `GET /listings/:id/market-analysis`.
- **`apps/web/src/components/listings/FairValueWidget.tsx`** (nouveau, composant dédié)
  - Fetch de l'analyse par `listingId` (self-contained), 3 états : skeleton / prêt / masqué.
  - **Badge** dérivé de `estimateVerdict` : `under` → « Opportunité » (vert, `TrendingDown`),
    `fair` → « Juste prix » (accent, `CheckCircle2`), `over` → « Sur-évalué » (rouge, `TrendingUp`).
  - **Range slider** : pointeur positionné à `sliderPositionPct(displayedPrice, low, high)` (0–100 %,
    clampé ; centré si fourchette dégénérée). Fonction pure exportée + testée isolément.
  - Ligne récap : prix affiché vs estimation médiane + « Confiance X% ».
  - Design system (tokens, dark mode). Transition du pointeur en CSS (`transition-all`), donc
    **neutralisée automatiquement** sous `prefers-reduced-motion` par la règle globale (B11) —
    aucune animation JS.
- **`apps/web/src/app/listings/[id]/page.tsx`** — import + montage de `<FairValueWidget>` dans la
  sidebar, entre le bloc « Score IA » et « Contact » (insertion factorisée, 4 lignes, pour limiter
  les conflits avec B7/B8 qui touchent ce fichier).
- **`apps/web/src/components/listings/__tests__/FairValueWidget.test.tsx`** (nouveau) — 12 tests.

## Décisions techniques
- **Composant dédié self-contained** (fetch interne par `listingId`) plutôt qu'un fetch dans la page :
  isole B6 du reste de la page (moins de conflits, réutilisable), et permet un skeleton local.
- **Badge dérivé de `estimateVerdict` (source backend)** plutôt que recalculé côté front : le backend
  a déjà la logique de seuils ; on reste cohérent avec B5 et l'éventuel bloc B5 frontend.
- **Masquage silencieux en cas d'échec** (pas de widget vide ni de donnée factice — règle D1/B8).
- **Slider clampé** : un prix hors fourchette colle à 0 % / 100 % ; le badge (under/over) porte
  l'information « hors fourchette ».

## Décision sur la sparkline
**Non affichée dans ce widget.** B6 strict = badge fair-value + range slider. La sparkline 12 mois
est marquée `syntheticPriceHistory: true` par le backend et relève du **bloc B5 frontend** (section
« Analyse de marché IA » complète), désormais livré dans le même lot — voir
`docs/features/b5-frontend-market-analysis.md`. C'est cette section (et pas le widget) qui affiche la
sparkline avec la mention « Données indicatives ». Les types `priceHistory`/`syntheticPriceHistory`
sont exposés dans `MarketAnalysis` et consommés par cette section.

## Comment tester
- Automatique : `cd apps/web && npm run test` (suite complète — 97 tests ; 12 pour le widget).
- Manuel : `npm run dev`, ouvrir une fiche `/listings/<id>` → dans la sidebar, le widget « Estimation
  IA » affiche le badge et le slider ; le pointeur se place selon le prix vs fourchette. Couper l'API
  → le widget disparaît proprement (pas de placeholder).

## Écarts / limitations connues
- Dépend de la qualité de l'estimation B5 (heuristique + Ollama borné) — voir
  `docs/features/b5-ai-market-analysis-backend.md` (confiance, comparables, Ollama optionnel).
- Le widget ne réexpose pas rendement locatif / délai de vente / comparables : ils relèvent du bloc
  B5 frontend, pas du fair-value B6.

## Suite
- Bloc B5 frontend (analyse de marché complète : sparkline signalée synthétique, rendement, délai,
  comparables, prix/m² quartier) — consommera les mêmes types `MarketAnalysis`.
- Réutilisation de `getMarketAnalysis` par C3 (assistant publication) et E1 (`/estimate`).
