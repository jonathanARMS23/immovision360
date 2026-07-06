# B5 — Analyse de marché IA enrichie (backend)

## Contexte
ROADMAP #18 / DesignSpecs §4.5 demandent, sur la fiche annonce `/listings/[id]`,
un bloc « analyse de marché » : estimation vs prix affiché, rendement locatif
estimé, délai de vente moyen du quartier, comparaison avec 3 biens similaires.
Le mockup Claude Design enrichit avec une sparkline prix 12 mois et un prix/m²
vs moyenne quartier.

Le modèle Prisma `ai.PriceEstimate` existait mais n'avait **jamais été peuplé**
(aucun service ne l'utilisait). Cette feature crée le moteur d'estimation qui le
remplit, moteur destiné à être réutilisé par **B6** (widget fair value), **C3**
(assistant publication) et **E1** (`/estimate`).

Cette tâche couvre **le backend uniquement** ; le frontend suit dans une tâche
séparée. B5 n'est donc PAS encore coché dans ROADMAP/IMPLEMENTATION_STRATEGY.

## Ce qui a changé
Fichiers créés :
- `apps/api/src/ai/market-analysis.service.ts` — `MarketAnalysisService.analyze(listingId)`.
- `apps/api/src/ai/market-analysis.service.spec.ts` — 12 specs unitaires (Prisma + Ollama mockés).
- `apps/api/test/listings-market-analysis.e2e-spec.ts` — 4 specs e2e (DB réelle, sans Ollama).

Fichiers modifiés :
- `apps/api/src/ai/ai.module.ts` — déclare et **exporte** `MarketAnalysisService`.
- `apps/api/src/listings/listings.module.ts` — importe `AiModule`.
- `apps/api/src/listings/listings.controller.ts` — nouvel endpoint
  `GET /listings/:id/market-analysis` (public, sans guard, comme `/similar`).

Avant : `ai.PriceEstimate` vide, aucune analyse de marché exposée.
Après : endpoint public retournant l'analyse complète + une ligne `PriceEstimate`
persistée à chaque appel.

## Endpoint
`GET /listings/:id/market-analysis` → `200` avec :

```jsonc
{
  "listingId": "…",
  "displayedPrice": 1000000,
  "pricePerM2": 10000,
  "estimate": { "low": 950000, "mid": 1000000, "high": 1050000,
                "confidence": 0.7, "model": "heuristic" },
  "estimateVsDisplayedPct": 0.0,      // + = affiché sous l'estimation (bonne affaire)
  "estimateVerdict": "fair",          // "under" | "fair" | "over"
  "rentalYield": { "monthlyRentEstimate": 3000, "annualRentEstimate": 36000,
                   "grossYieldPct": 3.6, "source": "comparables" },
  "sellingTime": { "averageDays": 75, "source": "default", "sampleSize": 0 },
  "comparables": [ { "id": "…", "title": "…", "price": 1000000, "surfaceM2": 100,
                     "pricePerM2": 10000, "city": "…", "district": "…",
                     "pricePerM2DeltaPct": 0.0 } ],
  "neighborhood": { "avgPricePerM2": 10000, "pricePerM2DeltaPct": 0.0, "sampleSize": 3 },
  "priceHistory": [ { "month": "2025-08", "price": 970000 }, … ],  // 12 points
  "syntheticPriceHistory": true,
  "generatedAt": "2026-07-06T…Z"
}
```

`404` si le bien n'existe pas.

## Heuristiques utilisées (toutes documentées dans le code)
- **Prix/m² de référence** : `features.priceM2` si déclaré, sinon `price / surfaceM2`.
- **Comparables** : même ville, même type, hors DRAFT, surface **±30 %**, triés
  par proximité de prix/m², **3 max**. Prolonge `GET /listings/:id/similar` (A6)
  en ciblant la surface (plus pertinent pour un calcul prix/m²).
- **Estimation** : médiane des prix/m² des comparables × surface. Demi-fourchette
  = dispersion (coefficient de variation) des comparables, **bornée [5 %, 15 %]**.
  Sans comparable : ancrage sur le prix affiché, fourchette large (15 %).
  Confiance ∈ [0,4 ; 0,85], croît avec le nombre de comparables, décroît avec la
  dispersion.
- **Ajustement Ollama (optionnel, borné)** : Ollama propose un point dans la
  fourchette ; le résultat est **systématiquement clampé à [low, high]**. Toute
  erreur / valeur non numérique / indisponibilité → repli sur le médian
  heuristique (`model: "heuristic"`). Ollama ne peut donc jamais produire une
  estimation seule ni sortir de la fourchette vérifiable.
- **Rendement locatif brut** : loyer/m² dérivé des vraies annonces `RENT` de la
  ville (`source: "comparables"`), sinon hypothèse par défaut `3,5 %/an`
  (`source: "default"`). Brut = loyer annuel / prix estimé × 100.
- **Délai de vente** : moyenne de `updatedAt − createdAt` sur les biens `SOLD` de
  la ville (`source: "city_sold"`), bornée [15, 365] j ; défaut **75 j** si aucun
  SOLD (`source: "default"`).
- **Prix/m² vs quartier** : moyenne prix/m² sur ≤50 biens même ville/type
  (hors DRAFT), et écart % du bien.
- **Sparkline 12 mois** : **série SYNTHÉTIQUE** (la base ne stocke pas
  d'historique de prix). Interpolation déterministe à croissance annuelle
  constante (3 %) se terminant sur l'estimation médiane du mois courant. Signalée
  explicitement par `syntheticPriceHistory: true`.

## Persistance
Chaque appel crée une ligne `ai.PriceEstimate` (`estimatedPrice`, `confidence`,
`model`, `featuresUsed` = snapshot des entrées : surface, prix affiché, prix/m²,
IDs comparables, moyenne quartier, rendement, délai). L'échec de persistance est
loggé mais **ne fait pas échouer** la réponse.

## Comment tester
```bash
cd apps/api
npm run test        # unitaires : market-analysis.service.spec.ts (12 tests)
npm run test:e2e    # e2e : listings-market-analysis.e2e-spec.ts (4 tests, DB réelle)
# manuel :
curl http://localhost:3001/listings/<id>/market-analysis | jq
```

## Écarts avec les specs / limitations connues
- **Ollama injoignable dans l'environnement de dev/test actuel** : vérifié
  (`curl localhost:11434` → down). Le service est conçu pour dégrader
  proprement (heuristique pure) ; les tests mockent Ollama. En prod avec Ollama
  actif, `model` devient `"<OLLAMA_MODEL>+heuristic"`.
- **Sparkline non réelle** : aucune donnée d'historique de prix en base → série
  synthétique/illustrative (drapeau `syntheticPriceHistory: true`). À remplacer
  quand un historique réel existera (table dédiée ou snapshots périodiques).
- **Délai de vente = proxy** : pas de champ `soldAt` en base → on utilise
  `updatedAt − createdAt` des biens `SOLD`. Approximatif (un `updatedAt` peut
  refléter une autre modification).
- **Rendement par défaut** : si aucune annonce `RENT` dans la ville, hypothèse
  fixe 3,5 %/an brut — à affiner par secteur si besoin.

## Suite
- Frontend B5 : bloc « analyse de marché » sur `/listings/[id]` (autre agent).
- Réutilisation du moteur par B6 (widget fair value), C3, E1.
- Optionnel : historique de prix réel pour remplacer la sparkline synthétique ;
  champ `soldAt` pour un délai de vente exact.
