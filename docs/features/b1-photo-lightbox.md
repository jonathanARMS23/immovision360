# B1 — Lightbox galerie photos

## Contexte
ROADMAP #6 (Sprint 2 — UX critique) / Epic B1 de `IMPLEMENTATION_STRATEGY.md`.
Spec DesignSpecs §4.3 : la galerie photos de `/listings/[id]` affichait l'image
en plein hero mais sans possibilité de la voir en plein écran. Cette feature
ajoute un overlay lightbox déclenché depuis les miniatures ou le compteur
« 1/N », avec navigation clavier, swipe mobile, zoom et fermeture Échap.

## Ce qui a changé
- **Nouveau** `apps/web/src/components/listings/PhotoLightbox.tsx` — composant
  client autonome. Props : `images: string[]`, `index: number`, `open: boolean`,
  `onClose: () => void`, `onIndexChange?: (i: number) => void`.
- **Nouveau** `apps/web/src/components/listings/__tests__/PhotoLightbox.test.tsx`
  — 12 tests Vitest + RTL.
- **Modifié** `apps/web/src/app/listings/[id]/page.tsx` :
  - import + montage de `<PhotoLightbox />`, nouvel état `lightboxOpen`.
  - Les miniatures du hero ouvrent désormais la lightbox à l'index cliqué
    (avant : changeaient seulement l'image hero).
  - Le compteur « 1/N » est devenu un `<button>` qui ouvre la lightbox.
  - `onIndexChange` re-synchronise `photoIdx` pour que le hero reflète la
    dernière photo consultée à la fermeture.

Comportement avant → après : clic miniature = simple switch hero → clic
miniature/compteur = overlay plein écran navigable.

## Décisions techniques
- **Composant contrôlé côté ouverture, non contrôlé côté index** : le parent
  possède `open`/`index` d'entrée mais la lightbox gère sa navigation interne
  et remonte les changements via `onIndexChange`. Évite un re-render du parent à
  chaque flèche tout en gardant le hero synchronisé.
- **Zoom** : niveaux 1× → 3× par pas de 1 (boutons +/−, touches `+`/`-`), plus
  un toggle 1× ↔ 2× au double-clic/double-tap. Quand zoom > 1×, le drag (souris
  via touch / doigt) fait du **pan** ; le swipe horizontal de navigation n'est
  actif qu'à 1× pour ne pas entrer en conflit.
- **Swipe mobile** : `touchstart/move/end`, seuil 50 px.
- **`prefers-reduced-motion`** : hook `usePrefersReducedMotion` (matchMedia +
  écoute des changements) ; désactive les transitions `transform` et les
  `transition-all` des miniatures quand l'utilisateur le demande. Pas de
  nouvelle dette sur ce point.
- **Accessibilité** : `role="dialog"`, `aria-modal`, labels ARIA sur tous les
  boutons, `aria-current` sur la miniature active, `alt` descriptif sur l'image.
- **Scroll lock** : `document.body.style.overflow = 'hidden'` pendant l'ouverture,
  restauré à la fermeture/démontage.
- **Design system** : overlay sur `rgba(13,15,26,0.94)` (= `--color-bg-inverse`),
  boutons ronds `bg-white/10` + `backdrop-blur`, `rounded-lg`. Fonctionne en dark
  mode (couleurs neutres blanc/transparent, indépendantes du thème).
- **`<img>` natif** plutôt que `next/image` : les URLs sont des sources externes
  variées (Unsplash / storage) et le zoom nécessite un contrôle direct du
  `transform` ; `eslint-disable` local documenté.
- **Aucun `any`** ; types explicites sur les handlers et les props.

## Comment tester
Manuel : `cd apps/web && npm run dev`, ouvrir `/listings/<id>`, cliquer une
miniature ou le compteur « 1/N ».
- ←/→ (clavier) et flèches à l'écran naviguent ; swipe sur mobile.
- `+`/`-` ou boutons zoom ; double-clic pour toggle 2× ; drag pour se déplacer.
- Échap / clic backdrop / bouton ✕ ferment.
- Activer « Réduire les animations » (OS) → transitions supprimées.

Automatisé : `cd apps/web && npm run test` → 33 tests passent (21 existants +
12 nouveaux pour `PhotoLightbox`).

## Écarts avec les specs / limitations connues
- Le pan en zoom n'est pas borné aux limites de l'image (on peut déplacer
  au-delà du cadre) — acceptable pour un premier niveau de zoom, à raffiner si
  besoin.
- Pas de zoom à la molette ni de pinch-to-zoom multi-touch (zoom par
  boutons/double-tap seulement, conforme à la spec « au moins un niveau »).
- `<img>` non optimisé par `next/image` (choix assumé ci-dessus).

## Suite
- (Optionnel) borner le pan, ajouter pinch-to-zoom, préchargement des images
  adjacentes.
