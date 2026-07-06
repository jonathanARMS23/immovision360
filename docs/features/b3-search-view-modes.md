# B3 — Vue Liste / Split / Carte sur `/search`

## Contexte
Épic B3 de `IMPLEMENTATION_STRATEGY.md` (dépend de A2 — Mapbox, `components/map/MapboxListingsMap.tsx`).
Le mockup prévoit 3 modes de consultation des résultats de recherche :
1. **Liste** — grille pleine largeur de `ListingCard`
2. **Split** — liste 54 % à gauche + carte Mapbox 46 % à droite
3. **Carte** — carte plein écran avec une liste flottante légère en overlay

Un toggle 3 modes existait déjà dans `apps/web/src/app/search/page.tsx` mais était **incomplet** :
le mode n'était pas persisté (retour à `split` à chaque reload), le ratio split était 55/45 au lieu
du 54/46 spécifié, et aucune transition inter-modes ne respectait `prefers-reduced-motion`.

## Ce qui a changé
- **`apps/web/src/store/app.store.ts`**
  - Persistance de `viewMode` dans `localStorage` (clé `iv_view_mode`).
  - `setViewMode` écrit la valeur choisie (try/catch pour mode privé / quota).
  - Nouvelle action `hydrateViewMode()` : relit `localStorage` au mount et valide la valeur
    contre `['split','list','map']` avant de l'appliquer (helper `isViewMode`).
- **`apps/web/src/app/search/page.tsx`**
  - Appel de `hydrateViewMode()` dans un `useEffect` au mount (restauration du mode persisté).
  - Ratio split corrigé : liste `lg:w-[54%]`, carte `lg:w-[46%]` (était 55/45).
  - Conteneur de contenu `key={viewMode}` + classe `animate-fade-slide-in` → léger fondu au
    changement de mode, neutralisé automatiquement par la règle globale
    `@media (prefers-reduced-motion: reduce)` de `globals.css` (B11).
  - A11y du toggle : `role="group"` + `aria-label`, chaque bouton avec `aria-label` (`Vue Liste`,
    `Vue Split`, `Vue Carte`) et `aria-pressed`.
  - Attributs `data-testid="search-view"` / `data-view-mode` pour la testabilité.
- **`apps/web/src/app/search/__tests__/page.test.tsx`** (nouveau) — 6 tests Vitest + RTL.

`MapboxListingsMap.tsx` est réutilisé tel quel (aucune duplication).

## Décisions techniques
- **Persistance : `localStorage` (clé `iv_view_mode`), pas la querystring.**
  Alternative écartée : `?view=split`. La querystring offrirait des URLs partageables, mais
  imposerait d'envelopper la page cliente dans un `<Suspense>` pour `useSearchParams` (bailout CSR
  Next 15) — surcoût non justifié ici. `localStorage` survit au reload, reste simple, et réutilise
  le pattern déjà présent dans le store (`iv_token`, `hydrateFavorites`).
- **Hydratation via `useEffect` au mount** (et non dans l'état initial du store) pour éviter tout
  mismatch d'hydratation SSR/CSR : le serveur rend toujours `split`, le client réaligne au mount.
- **Transition** : réutilisation de l'utilitaire CSS existant `animate-fade-slide-in` plutôt qu'une
  nouvelle animation, pour bénéficier gratuitement de la neutralisation `prefers-reduced-motion`
  déjà en place (B11).

## Comment tester
- Automatique : `cd apps/web && npm run test` (suite complète — 47 tests, dont 6 pour `/search`).
- Manuel :
  1. `cd apps/web && npm run dev`, ouvrir `http://localhost:3000/search`.
  2. Basculer entre Liste / Split / Carte via le toggle en haut à droite.
  3. Recharger la page → le dernier mode choisi est restauré.
  4. Activer « Réduire les animations » dans l'OS → le changement de mode ne fait plus de fondu.

## Écarts avec les specs / limitations connues
- La carte n'affiche des marqueurs que si `NEXT_PUBLIC_MAPBOX_TOKEN` est défini ; sinon
  `MapboxListingsMap` rend son fallback (comportement A2 inchangé).
- Le split n'est en 54/46 qu'à partir du breakpoint `lg` ; en dessous, la liste passe pleine largeur
  et la carte est masquée (mobile-first, conforme au comportement existant).

## Suite
- B4 (heatmap prix) s'appuiera sur la même carte en modes split/carte.
- Persistance querystring possible ultérieurement si le partage d'URL de recherche devient un besoin.
