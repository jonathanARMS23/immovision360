# Nettoyage de la dette lint (3 apps) + gate lint bloquant

## Contexte
La CI (F2) avait dû rendre les steps `lint` non bloquants (`continue-on-error:
true`) car les 3 apps accumulaient une dette lint (backlog #22). Objectif de
cette tâche : ramener `npm run lint` à **zéro erreur** sur `apps/api`, `apps/web`
et `apps/360`, puis retirer les `continue-on-error` pour rendre le gate lint
bloquant.

Règle suivie : **corriger le code**, pas désactiver les règles. Aucune
désactivation massive ; les seules relaxations sont des options de config
standard justifiées (voir apps/api) et de rares exceptions ponctuelles commentées.

## Résultat
- `apps/api`, `apps/web`, `apps/360` : `npm run lint` → **EXIT 0, 0 erreur**.
- `continue-on-error` retirés des 3 steps `lint` de `.github/workflows/ci.yml`.
- Builds verts (api `nest build`, web/360 `next build`) et tests inchangés
  (api 66 unit + e2e vérifiés ; web **153** tests Vitest).

## apps/360
Cause racine : **aucune config ESLint** ni dépendance eslint (le script `eslint`
échouait « no config »).
- Ajout `apps/360/eslint.config.mjs` (flat config Next, miroir de apps/web) +
  devDeps `eslint` + `eslint-config-next`.
- Corrections (12 erreurs) : `PanoCanvas` (reset de ref pendant le render →
  `useEffect`), `page.tsx`/`mobile/page.tsx` (`addAria` utilisé avant déclaration
  → `useCallback` remonté), `setToast(hs as any)` → `setToast(hs)`,
  `no-unescaped-entities` (apostrophes → ’), `FloorPlanEditor` (`useMemo`),
  paramètre/import inutilisés retirés.
- 1 exception commentée : `set-state-in-effect` sur le reset `setLoading(true)`
  d'un fetch keyed sur `listingId` (pattern canonique de data-fetching).

## apps/api
236 problèmes → 0. Répartition :
- **Code de prod** (corrigé) : `current-user.decorator` (`getRequest<{user?}>()`),
  `ai.service` (`JSON.parse` typé `unknown`), `supabase.provider` (annotation de
  retour retirée → type inféré).
- **Config** (`eslint.config.mjs`, améliorations standard, PAS d'affaiblissement
  des règles de prod) :
  - `no-unused-vars` : `argsIgnorePattern/varsIgnorePattern/caughtErrorsIgnorePattern:
    '^_'` (convention `_` déjà utilisée dans le code) + `ignoreRestSiblings: true`
    (idiome `const { drop, ...rest }`).
  - **Override fichiers de tests** (`*.spec.ts`, `*.e2e-spec.ts`, `test/**`) :
    `no-unsafe-*` + `require-await` désactivés — les mocks Jest sont `any` par
    nature et souvent `async` pour la parité de signature. Le code de production
    conserve toutes les règles type-checked strictes.
- **Dette morte** retirée : param `overrides` non spread (bug latent corrigé),
  imports/vars de test inutilisés.

## apps/web
31 problèmes (26 erreurs) → 0. Traitement par famille :
- **`no-unescaped-entities`** (apostrophes) : remplacées par l'apostrophe
  typographique ’ dans 8 fichiers (pages listing/pe, DealCard, Home*, Footer).
- **`react-hooks/refs` (refs pendant le render)** :
  - `MapboxListingsMap` : refs « dernière valeur » mises à jour dans un
    `useEffect` (au lieu du render) ; directives `eslint-disable` obsolètes
    retirées.
  - `PhotoLightbox` : `dragStart.current` (lu en render) remplacé par un état
    `dragging` basculé au début/fin de geste.
- **`react-hooks/set-state-in-effect`** — refactors sans disable :
  - matchMedia SSR-safe → **`useSyncExternalStore`** : `usePrefersReducedMotion`
    (+ suppression du hook dupliqué dans `PhotoLightbox`), flag `mounted` de
    `Navbar`.
  - Fetch/loading → **statut dérivé** (clé associée au résultat) : `FairValueWidget`,
    `AIMarketAnalysis`, `agent/page` (+ réutilise `useAgentGuard`), `search/page`,
    `ListingWizard/StepPrice`.
  - Debounce → **valeur dérivée masquée** + `setState` déplacé dans le timer :
    `useNlpParse`, `ListingWizard/StepLocation`.
  - Reset sur changement de prop → **ajustement pendant le render** (pattern React
    recommandé, `store previous`) : `PhotoLightbox` (open), `InvestModal` (open).
  - Garde de rôle → **état dérivé** + effet limité à la redirection :
    `useAgentGuard`.
- **Warnings** : imports/vars inutilisés retirés (`pe/page` Calendar, tests
  `beforeEach`/`screen`).

## Coordination
- `apps/web/src/components/agent/ListingWizard/steps.tsx` (`StepPrice`) et
  `Navbar.tsx` étaient édités en parallèle (E1-frontend / C3 task #25). Refactors
  appliqués en dernier après relecture ; l'agent #25 doit intégrer la nouvelle
  forme de `StepPrice` (statut dérivé) lors du branchement sur `/ai/estimate`.
- `main.ts` (apps/api) porte encore 1 **warning** `no-floating-promises` sur
  `bootstrap()` — fichier F3 (monitoring), règle `warn` non bloquante, laissé à F3.

## Comment vérifier
```bash
cd apps/api && npm run lint && npm run build && npm test
cd apps/web && npm run lint && npm test && npm run build
cd apps/360 && npm run lint && npm run build
```

## Limitations / suite
- L'override de tests (apps/api) est volontairement large sur les `no-unsafe-*` ;
  si l'équipe préfère typer les mocks Jest un par un, il pourra être retiré.
- Le warning `bootstrap()` de `main.ts` sera nettoyé par F3 (`void bootstrap()`
  ou `.catch`).
