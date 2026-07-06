# B4 — Heatmap prix sur la carte `/search`

## Contexte
Item #20 de `ROADMAP.md` / Épic B4 de `IMPLEMENTATION_STRATEGY.md`, débloqué par A2 (migration Mapbox)
et enchaîné sur B3 (3 modes de vue). Spec DesignSpecs §3.5 : couche optionnelle sur la carte Mapbox
montrant la densité de prix par zone (rouge = cher, vert = accessible), activable via un toggle dans
la barre de filtres. Seul mode pertinent : carte / split (la heatmap n'a pas de sens en vue liste).

## Ce qui a changé
- **`apps/web/src/components/map/MapboxListingsMap.tsx`**
  - Nouvelle prop `showHeatmap?: boolean` (défaut `false`).
  - Source GeoJSON **non clusterisée** dédiée (`listings-heat`) + couche `type: 'heatmap'`
    (`listings-heatmap`), ajoutée **avant** les couches clusters/points (donc rendue en dessous).
  - `heatmap-weight` pondéré par `price` (interpolation linéaire `HEAT_PRICE_MIN` 50 000 €
    → `HEAT_PRICE_MAX` 2 000 000 €), `heatmap-color` en rampe vert→jaune→rouge, `heatmap-radius`
    et `heatmap-intensity` fonction du zoom, `heatmap-opacity` qui décroît en zoomant pour laisser
    place aux marqueurs.
  - Visibilité gérée sans reconstruire la carte : `visibility` initiale posée au setup via
    `showHeatmapRef`, puis basculée par `setLayoutProperty` dans un effet dédié, gardé par
    `layersReadyRef` (jamais toucher une couche avant sa création → pas de throw Mapbox).
  - L'effet de synchronisation des données met à jour les **deux** sources (`listings` +
    `listings-heat`).
- **`apps/web/src/app/search/page.tsx`**
  - État local `showHeatmap` + bouton toggle (icône `Flame`, `aria-pressed`, tokens design system,
    dark mode) rendu **uniquement** en mode `map` ou `split`, à côté du toggle de vue.
  - `showHeatmap` passé aux deux instances de `MapboxListingsMap` (split + carte).
  - Légende gradient « Accessible → Cher » (`data-testid="heatmap-legend"`) affichée en overlay
    quand la heatmap est active.
- **Tests**
  - `apps/web/src/components/map/__tests__/MapboxListingsMap.test.tsx` — +4 tests (couche heatmap
    ajoutée & cachée par défaut, visible si `showHeatmap` au mount, bascule via `setLayoutProperty`,
    coexistence source clusterisée + source heatmap). Mock `mapbox-gl` enrichi de `setLayoutProperty`.
  - `apps/web/src/app/search/__tests__/page.test.tsx` — +2 tests (toggle présent en split/map
    seulement, bascule off→on qui propage `showHeatmap` à la carte + affiche la légende).

## Décisions techniques
- **Source séparée non clusterisée pour la heatmap.** Le clustering (A2) agrège les points en
  features `point_count` sans propriété `price` : pondérer la heatmap par prix sur la source
  clusterisée serait faux. Une seconde source `listings-heat` préserve les listings individuels tout
  en gardant clusters + marqueurs intacts sur la source d'origine.
- **Toggle en état local (pas persisté).** Contrairement au mode de vue (B3, persisté localStorage),
  la heatmap est un affichage ponctuel ; pas de besoin produit de la mémoriser. Réactivable
  trivialement si besoin (même pattern que `iv_view_mode`).
- **Visibilité via `setLayoutProperty`** plutôt que add/remove de couche : idiomatique Mapbox, évite
  de reconstruire la source/couche à chaque bascule.
- **Toggle visible seulement en map/split** : cohérent avec B3, la heatmap n'existe que là où une
  carte est à l'écran.

## Comment tester
- Automatique : `cd apps/web && npm run test` (suite complète — 59 tests ; 13 pour la carte,
  8 pour `/search`).
- Manuel (nécessite `NEXT_PUBLIC_MAPBOX_TOKEN`) :
  1. `cd apps/web && npm run dev`, ouvrir `http://localhost:3000/search`.
  2. En vue Split ou Carte, cliquer le bouton « Prix » (icône flamme) → la heatmap apparaît
     (zones vertes = accessibles, rouges = chères) + légende en bas à droite.
  3. Passer en vue Liste → le toggle disparaît (pas de carte).
  4. Vérifier en dark mode (`data-theme="dark"`) : toggle et légende suivent les tokens.

## Écarts avec les specs / limitations connues
- Le poids mélange ventes (€) et locations (€/mois) sur une même échelle de prix : une location
  pèsera quasi nul. Acceptable pour une densité indicative ; une échelle par type de transaction
  serait une amélioration future.
- La heatmap ne s'affiche que si un token Mapbox est configuré (sinon fallback carte inchangé, A2).
- Pas de bucketisation géographique explicite (quartier) : on s'appuie sur le rendu de densité natif
  Mapbox pondéré par prix, conforme à l'esprit de la spec.

## Suite
- Éventuelle échelle de poids distincte vente / location.
- Possibilité d'ajouter un contrôle d'intensité/rayon si retour utilisateur.
