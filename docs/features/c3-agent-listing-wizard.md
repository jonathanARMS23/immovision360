# C3 — Assistant de publication d'annonce `/agent/new`

## Contexte
Item #12 de `ROADMAP.md` / Épic C3 de `IMPLEMENTATION_STRATEGY.md` — le plus gros morceau d'Epic C.
Wizard 6 étapes réservé aux agents (guard `AGENT|ADMIN`), qui aboutit à la création d'une annonce.
S'appuie sur : C1 (`agentApi.uploadPhotos` / `createListing`), A2/B3/B4 (Mapbox), B5/B6 (moteur
d'estimation IA).

## Ce qui a changé
Fichiers créés :
- `apps/web/src/app/agent/new/page.tsx` — page, guard de rôle via `useAgentGuard`, monte le wizard.
- `apps/web/src/hooks/useAgentGuard.ts` — hook de garde réutilisable (extrait de la logique de C2),
  utilisé par `/agent/new` (`/agent` laissé inchangé pour ne pas risquer sa suite de tests).
- `apps/web/src/components/agent/ListingWizard/`
  - `types.ts` — `WizardData`, `WIZARD_STEPS`, `validateStep` (validation par étape, pure),
    `toCreateListingInput` (mapping payload), `computeIndicativeEstimate` (estimation pure).
  - `steps.tsx` — les 6 composants d'étape.
  - `ListingWizard.tsx` — orchestrateur (barre de progression, navigation, soumission).
  - `index.ts`.
- `apps/web/src/lib/geocode.ts` — wrapper Mapbox Geocoding API (forward), + `mapFeatureToResult`.

Fichiers modifiés :
- `apps/web/src/lib/api.ts` — `CreateListingInput` étendu aux équipements (floor, totalFloors,
  parking, cellar, balcony, terrace, pool, elevator).

Tests créés :
- `components/agent/ListingWizard/__tests__/wizard-logic.test.ts` — 11 tests (validation,
  estimation, mapping, geocode).
- `app/agent/new/__tests__/page.test.tsx` — 6 tests (guard, navigation, validation, soumission).

## Les 6 étapes
1. **Type** — Vente / Location (boutons `aria-pressed`).
2. **Localisation** — champ adresse avec **autocomplétion Mapbox Geocoding** (debounce 350 ms),
   sélection → remplit ville/quartier/lat/lng ; champs ville/quartier éditables manuellement (marche
   sans token) ; carte `MapboxListingsMap` avec pin unique si coordonnées connues.
3. **Caractéristiques** — surface, pièces, chambres, SdB, DPE (A–G), équipements (toggles).
4. **Photos** — drag & drop + sélection fichier → `agentApi.uploadPhotos` (bucket `listings`, C1) ;
   miniatures réordonnables (↑/↓), suppression, badge « Principale » sur la 1ʳᵉ.
5. **Prix** — saisie + **estimation indicative** (voir écart ci-dessous).
6. **Récapitulatif** — titre, description, résumé ; **Enregistrer en brouillon** (`DRAFT`) ou
   **Publier** (`ACTIVE`) → `agentApi.createListing` → redirection `/agent`.

Barre de progression (`role="progressbar"`) + validation par étape bloquant « Suivant » avec message
d'erreur (`role="alert"`). Design system (tokens, dark mode). Transitions en CSS pur → neutralisées
par `prefers-reduced-motion` (règle globale B11) ; aucune animation JS.

## Écart estimation IA à l'étape 5 — ✅ RÉSOLU (2026-07-06, via E1)
Le moteur B5 (`MarketAnalysisService.analyze(listingId)`) ne fonctionne que sur un listing
existant. À l'étape 5, aucun listing n'est encore créé.

**Solution initiale (obsolète)** : estimation indicative **côté client**
(`computeIndicativeEstimate`) = médiane des prix/m² des comparables de la ville+type ×
surface, ±10 %. Fonctionnelle mais approximative (heuristique client, pas d'ajustement état/IA).

**Solution finale (E1)** : `StepPrice` appelle désormais l'endpoint public réel
`POST /ai/estimate` via `estimateApi.estimate({ city, type, surface, rooms })`. Même moteur que
B5 (comparables ville+type, repli quartier, facteur d'état, ajustement Ollama borné). Le pattern
de statut dérivé (`estimateData` + `estimateKey`, `setState` dans le `.then` uniquement) est
conservé. Gestion honnête des cas limites :
- `basedOn: 'insufficient'` → message « pas assez de comparables », aucun prix affiché.
- Échec API → message « estimation indisponible », aucune fourchette inventée.
- Bouton « Utiliser » pré-remplit le prix avec la médiane (`estimate.mid`) de l'API.

`computeIndicativeEstimate` reste exportée/testée dans `types.ts` (pure) mais n'est plus
consommée par `steps.tsx`. Voir `docs/features/e1-estimate-frontend.md`.

## Autres décisions techniques
- **Geocoding en direct** (pas de composant réutilisable existant) via Mapbox Geocoding API ;
  dégradation propre (retourne `[]` sans token/erreur, saisie manuelle possible).
- **Pin unique** réutilise `MapboxListingsMap` (une liste d'un élément) plutôt qu'un nouveau
  composant carte.
- **Réordonnancement photos** par boutons ↑/↓ (déterministe, testable) en plus du drag & drop
  fichiers ; évite la fragilité du DnD HTML5 en test.
- **Logique pure isolée** dans `types.ts` (validation, mapping, estimation) → testée sans rendu.

## Comment tester
- Automatique : `cd apps/web && npm run test` (suite complète — 153 tests ; 17 pour C3).
- Manuel (token Mapbox + compte AGENT) : `/agent/new` → parcourir les 6 étapes ; l'autocomplétion
  d'adresse propose des résultats ; l'upload photo pousse vers le bucket ; l'étape prix montre une
  estimation indicative si des comparables existent ; « Publier » crée l'annonce et redirige vers
  `/agent`.

## Limitations connues
- Estimation étape 5 indicative (voir écart) — pas le moteur B5 complet.
- Réordonnancement principalement via boutons ↑/↓ ; le drag-and-drop concerne l'ajout de fichiers.
- Validation volontairement légère (brouillon permissif) ; le backend `CreateListingDto` reste la
  validation faisant foi.

## Suite
- Endpoint d'estimation ad hoc (B5/E1) pour remplacer l'estimation indicative de l'étape 5.
- Éventuel drag-and-drop de réordonnancement des miniatures (au-delà des boutons).
