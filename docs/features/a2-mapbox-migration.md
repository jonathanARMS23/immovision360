# A2 — Migration cartes Leaflet → Mapbox GL JS — 2026-07-03

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic A. Correction actée le 2026-07-03 : Mapbox est la cible confirmée (conforme aux specs d'origine), pas Leaflet — `LeafletMap.tsx`/`ListingsMap.tsx` étaient un choix provisoire à remplacer.

## Ce qui a changé
- **Créés** : `apps/web/src/components/map/MapboxListingsMap.tsx` (composant, réutilise l'interface `ListingsMapProps` de l'ancien `ListingsMap.tsx`), `apps/web/src/components/map/mapbox-utils.ts` (transformation listings → GeoJSON).
- **Supprimés** : `apps/web/src/components/map/LeafletMap.tsx`, `ListingsMap.tsx`, dépendances `leaflet`/`react-leaflet`/`@types/leaflet`.
- **Branché** : `apps/web/src/app/search/page.tsx` utilise désormais `MapboxListingsMap`.
- **Nouvelle infra de test** : Vitest + React Testing Library + jsdom pour `apps/web` (n'existait pas avant), isolée de Jest côté `apps/api`. 21 tests (`mapbox-utils.test.ts`, `MapboxListingsMap.test.tsx`, `MapboxListingsMap.fallback.test.tsx`).

## Décisions techniques
- **API impérative `mapbox-gl` plutôt que `react-map-gl`** : évite tout risque de friction peer-deps avec React 19, et correspond à ce que les specs testent nativement.
- **Clustering via `addSource({cluster: true})` + 3 layers conventionnels** (clusters, cluster-count, unclustered-point) — pattern standard Mapbox GL JS, pas de lib de clustering tierce.
- **`setupLayers` déférée à l'événement `load`** (avec fallback `isStyleLoaded()`) : Mapbox GL JS lève une exception si on appelle `addSource`/`addLayer` avant que le style ait fini de charger. Ce risque a été identifié en cours de route (pas dans le plan initial) et corrigé avant de considérer la feature terminée — les tests ont été ajustés pour émettre explicitement l'événement `load`, plutôt que de contourner le problème.
- **Token Mapbox en `NEXT_PUBLIC_MAPBOX_TOKEN`** : c'est un token public (`pk.`) par design Mapbox, pas un secret serveur — confirmé en revue qu'aucune clé privée (`sk.`) n'est utilisée côté client.

## Comment tester
```bash
cd apps/web && npx vitest run   # 21/21 attendu
cd apps/web && npx tsc --noEmit # seule l'erreur préexistante pe/page.tsx:131 doit subsister
```
Manuel : ouvrir `/search`, vérifier que la carte Mapbox s'affiche (clustering visible en dézoomant), clic sur un point → sélection du listing correspondant. Dark/light mode : le style de tuiles doit changer (voir limitation ci-dessous pour les couleurs de points).

## Écarts avec les specs / limitations connues
- **Couleurs des clusters/points en dur** (`#7B79D4`, `#2C2B5E`) : correctes en valeur mais ne suivent pas le thème dynamiquement comme le style de tuiles (`light-v11`/`dark-v11`) le fait déjà — en dark mode, les points non-cluster restent à la couleur accent *light*. Mapbox GL peint en WebGL, les `var(--...)` CSS n'y sont pas résolvables directement ; il faudrait dériver la couleur via `getIsDarkTheme()` comme pour le style. Non bloquant, amélioration future.
- **Découverte importante, hors scope de cette feature mais à traiter en priorité** : `npm run build` d'`apps/web` échoue actuellement à cause d'une erreur TypeScript préexistante et sans rapport (`src/app/pe/page.tsx:131`, `TS2322 ... not assignable to 'never'`) — ce n'est plus un simple avertissement `tsc`, ça bloque le **build de production**. Élevé en priorité dans `ROADMAP.md`.
- Le scope initial mentionnait un module carte sur la homepage — vérifié après coup : `apps/web/src/app/page.tsx` ne référence aucun composant carte actuellement, il n'y a donc rien à migrer là (section pas encore construite, pas un oubli de cette migration).

## Suite
- Corriger `pe/page.tsx:131` en priorité (bloque `npm run build`).
- Dériver les couleurs de layer du thème pour la cohérence dark mode complète.
- Vérifier/brancher le module carte de la homepage si pas déjà fait.
- Continuer Epic A (`IMPLEMENTATION_STRATEGY.md`) : A3 (RBAC), A5 (extensions.sql), A6 (endpoints manquants).
