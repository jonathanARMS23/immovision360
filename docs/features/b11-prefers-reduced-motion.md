# B11 — `prefers-reduced-motion` global

## Contexte
DesignSpecs §2.10 exige que **toutes** les animations décoratives du produit respectent la
préférence système « réduire les animations » (`@media (prefers-reduced-motion: reduce)`).
Comble l'écart ROADMAP #17 (Sprint 4) / Epic B11 de `IMPLEMENTATION_STRATEGY.md`.

Objectif accessibilité : les utilisateurs sensibles au mouvement (troubles vestibulaires,
migraines, TDAH…) ne doivent pas subir de mouvement non essentiel, sans pour autant perdre
l'accès au contenu (rien ne doit rester invisible ou figé mi-transition).

## Ce qui a changé

### `apps/web/src/app/globals.css`
Ajout d'un bloc `@media (prefers-reduced-motion: reduce)` en fin de fichier :

- `html { scroll-behavior: auto }` — le smooth-scroll (défini ligne 99) redevient instantané.
- Sélecteur universel (`*, *::before, *::after`) avec `!important` :
  - `animation-duration: 0.01ms` + `animation-iteration-count: 1` → les animations en boucle
    (`shimmer`, `pulse`, `spin` du loader, `animate-ping`, `animate-bounce`) s'exécutent une
    seule frame quasi instantanée : plus de mouvement perçu, mais l'élément reste visible.
  - `transition-duration: 0.01ms` + delays à 0 → les transitions (`.reveal`, `transition-all`
    des miniatures, hovers) sautent directement à l'état final.
  - Les animations `forwards` (`fadeSlideUp`, `dropIn`, `scaleIn`, `fadeSlideIn`) atterrissent
    sur leur `to {}` : `opacity: 1`, `transform` neutre → **le contenu reste utilisable**.

### `apps/web/src/components/listings/PhotoLightbox.tsx`
Aucun changement nécessaire : le composant respectait **déjà** la préférence côté JS via le
hook `usePrefersReducedMotion()` (`window.matchMedia('(prefers-reduced-motion: reduce)')`),
qui coupe la transition de transform de l'image et le `transition-all` des miniatures. C'est
le pattern de référence pour toute animation pilotée en JS dans `apps/web`.

### `apps/web/src/components/listings/__tests__/PhotoLightbox.test.tsx`
Ajout d'un bloc `describe('prefers-reduced-motion')` (2 tests) :
- motion autorisé (`matchMedia.matches = false`) → `img.style.transition === 'transform 0.2s ease-out'` ;
- motion réduit (`matchMedia.matches = true`) → `img.style.transition === 'none'`.

## Décisions techniques
- **Approche « collapse » plutôt que `animation: none`.** Mettre `animation-duration: 0.01ms`
  (au lieu de supprimer l'animation) garantit que les animations `forwards` déclenchent quand
  même leur callback `animationend` et posent leur état final — supprimer l'animation aurait
  laissé certains éléments à `opacity: 0`. Pattern éprouvé (cf. Andy Bell / reset CSS modernes).
- **Sélecteur universel `!important`.** Choix volontaire d'un filet de sécurité global : toute
  animation future (y compris classes Tailwind `animate-*` ajoutées plus tard) est couverte
  sans intervention. Le coût (spécificité) est acceptable pour une règle purement média.
- **Pas de code JS mort pour un viewer 360°.** Le brief demandait de couper l'auto-rotate d'un
  éventuel panorama Three.js. **Vérification faite : `apps/web` ne contient plus aucun viewer
  Three.js/R3F** (dépendances et usage absents — `grep` sur `three|@react-three|panorama|
  OrbitControls|useFrame` → 0 résultat). Le viewer 360° dupliqué a été retiré le 2026-07-03
  (voir CLAUDE.md) ; le CTA « visite virtuelle » pointe désormais vers `apps/360` via
  `NEXT_PUBLIC_TOUR360_URL`. Aucun auto-rotate à désactiver côté `apps/web`. Le pattern
  `matchMedia` reste disponible dans `PhotoLightbox` si `apps/360` doit être traité séparément.

## Comment tester

### Manuel (Chrome/Edge DevTools)
1. `cd apps/web && npm run dev`, ouvrir `http://localhost:3000`.
2. DevTools → **⋮ / More tools → Rendering** → section **Emulate CSS media feature
   `prefers-reduced-motion`** → sélectionner `reduce`.
3. Vérifier : le shimmer du titre hero s'immobilise, les points `animate-pulse`/`animate-ping`
   cessent de clignoter/pulser, le loader spinner ne tourne plus, les cartes n'ont plus de
   fade/slide à l'apparition, le scroll d'ancre est instantané — **et tout le contenu reste
   visible et cliquable**.
4. Repasser sur `no-preference` → les animations reviennent normalement.
5. macOS : Réglages Système → Accessibilité → Affichage → « Réduire les animations ».

### Automatisé
```bash
cd apps/web && npm run test
```
41 tests passent, dont les 2 nouveaux (`PhotoLightbox › prefers-reduced-motion`).

## Écarts avec les specs / limitations connues
- La règle globale couvre `apps/web`. **`apps/360` (éditeur/visite 360°, port 3002) n'est pas
  traité ici** : c'est un service autonome avec sa propre stack de rendu — son auto-rotate
  panorama devra respecter `prefers-reduced-motion` dans un lot dédié à `apps/360`.
- `scroll-behavior: smooth` posé en JS (scrollIntoView) n'est pas couvert par le CSS ; à ce
  jour aucun appel de ce type dans `apps/web`.
- jsdom n'implémente pas `matchMedia` : les tests le polyfillent (déjà en place dans le fichier
  de test) ; c'est un test de la logique du composant, pas du rendu réel de la média-query.

## Suite
- Appliquer le même respect de `prefers-reduced-motion` dans `apps/360` (auto-rotate panorama,
  transitions d'éditeur) — lot séparé.
- B12 (micro-interactions homepage : tilt 3D, parallax) devra dès sa conception brancher le
  hook `matchMedia` / la règle globale pour rester conforme.
