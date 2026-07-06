# B12 — Micro-interactions homepage

## Contexte
Item **B12** de `IMPLEMENTATION_STRATEGY.md` (Epic B, P2 « polish »). Objectif : rapprocher
l'expérience du mockup Claude Design en ajoutant trois micro-interactions premium tout en
respectant `prefers-reduced-motion` (règle globale posée par B11).

Trois besoins :
1. Parallax léger sur le hero de la homepage.
2. Tilt 3D léger sur `ListingCard` au survol.
3. Transitions de page fade + slide 220 ms.

## Ce qui a changé

### Nouveau hook partagé — `apps/web/src/hooks/usePrefersReducedMotion.ts`
Détecte `matchMedia('(prefers-reduced-motion: reduce)')` et reste synchronisé (listener
`change`). Renvoie `true` quand l'utilisateur demande un mouvement réduit, pour couper la
**motion pilotée par JS** (le CSS global de B11 ne neutralise que les durées de transition/animation,
pas les transforms calculées en JS). Réplique le pattern local déjà présent dans `PhotoLightbox`
(B1), désormais factorisé pour le réutiliser.

### Hero parallax — `apps/web/src/components/home/HeroSection.tsx`
- Les slides de fond sont désormais enveloppés dans un calque `data-testid="hero-parallax"`.
- Un listener `scroll` (throttlé via `requestAnimationFrame`, `passive`) applique
  `translate3d(0, scrollY * 0.3, 0) scale(1.08)` au calque → dérive lente vs le contenu.
- Le `scale(1.08)` constant donne de la marge pour dériver sans exposer les bords.
- **Skip total si reduced-motion** : le listener n'est pas installé, `parallaxY` reste 0 →
  rendu statique.

### Tilt 3D — `apps/web/src/components/listings/ListingCard.tsx`
- Le tilt 3D au survol **existait déjà** mais ignorait `prefers-reduced-motion` côté JS.
- `onMouseMove` retourne immédiatement si `usePrefersReducedMotion()` est vrai → le transform
  reste `rotateX(0) rotateY(0)`, plus aucun mouvement au survol.
- Ajout d'un `data-testid="listing-tilt"` pour la testabilité.

### Transitions de page — `apps/web/src/app/template.tsx` (nouveau)
- `template.tsx` (App Router) se remonte à chaque navigation → bon emplacement pour une
  animation d'entrée par page.
- Fade + slide-up sur **220 ms** (`opacity 0→1`, `y 8→0`), easing `cubic-bezier(0.16, 1, 0.3, 1)`
  (aligné sur `--ease-out` du design system) via Framer Motion.
- **Bypass total si reduced-motion** : rend les enfants sans wrapper ni transform.

## Décisions techniques
- **Framer Motion plutôt que CSS/View Transitions** : `framer-motion@^12.38.0` est **déjà** une
  dépendance de `apps/web` (vérifié dans `package.json`) — aucune dépendance ajoutée. `template.tsx`
  est le mécanisme App Router idiomatique pour une transition par page.
- **Hook JS dédié pour reduced-motion** : le CSS global de B11 ne peut pas annuler un transform
  inline calculé en JS (tilt, parallax) ; il faut le court-circuiter en amont côté logique.
- **rAF throttle sur le scroll** : évite de recalculer le transform à chaque event scroll.
- **Scale constant sur le calque parallax** : évite un saut visuel de scale au démarrage du scroll.
- **Cohérence du pattern reduced-motion** : le hook reproduit volontairement l'implémentation
  SSR-safe de `PhotoLightbox` (état initial `false` puis mise à jour en effet) plutôt qu'un
  initializer lazy qui provoquerait un mismatch d'hydratation.

## Comment tester
```bash
cd apps/web && npm run test   # 85 tests verts, dont :
#   src/hooks/__tests__/usePrefersReducedMotion.test.tsx (3)
#   src/components/listings/__tests__/ListingCard.test.tsx (3)
#   src/components/home/__tests__/HeroSection.test.tsx (2)
```
Manuel :
- Homepage : scroller → le fond du hero dérive plus lentement que le contenu.
- Survoler une `ListingCard` → léger tilt 3D suivant la souris.
- Naviguer entre pages → fade + slide de 220 ms.
- Activer « Réduire les animations » (OS) → parallax, tilt et transitions désactivés.

## Écarts / limitations connues
- **Lint** : `npm run lint` était **déjà rouge avant B12** (20 erreurs pré-existantes :
  `react/no-unescaped-entities` dans plusieurs pages, `set-state-in-effect` dans `Navbar`,
  `PhotoLightbox`, `search`, `agent`, `InvestModal`, `Cannot access refs during render` dans
  `MapboxListingsMap`…). Le hook `usePrefersReducedMotion` déclenche le même
  `set-state-in-effect` que `PhotoLightbox` — pattern volontaire et SSR-safe, non une régression
  de classe. `npx tsc --noEmit` passe, aucun `any`.
- Le tilt et le zoom d'image au survol de `ListingCard` restent des transitions CSS : sous
  reduced-motion leur durée est ~0 (état final instantané, conforme à la philosophie B11).

## Suite
- Rien de bloquant. B12 est terminé (marqué ✅).
