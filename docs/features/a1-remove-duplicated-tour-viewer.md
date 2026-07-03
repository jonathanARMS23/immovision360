# A1 — Retrait du viewer de visite virtuelle dupliqué (apps/web → apps/360) — 2026-07-03

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic A (fondations). `apps/web` embarquait un viewer de visite virtuelle utilisant encore le SDK Anthropic, redondant avec `apps/360` (ImmoVision360, Ollama) qui est le vrai produit de visite virtuelle. Décision actée avec Jonathan le 2026-07-03 : retirer le doublon plutôt que le rebrancher sur Ollama.

## Ce qui a changé
**Supprimé (`apps/web`)** : `app/virtual-tour/[id]/page.tsx`, `app/api/virtual-tour/chat/route.ts`, `components/virtual-tour/*` (MiniMap, RoomNav, HotspotDetailPanel, NLPGuidePanel, PanoramaScene), `lib/virtual-tour-data.ts`, `types/virtual-tour.ts`, `types/r3f.d.ts`, et les dépendances `@anthropic-ai/sdk`, `@react-three/fiber`, `@react-three/drei`, `three` (+ `json-schema-to-ts`, `ts-algebra` orphelines).

**Créé (`apps/360`)** : `app/tour/[listingId]/page.tsx` + `TourViewer.tsx` — vue de consultation **publique, lecture seule** (aucun composant d'édition), consommant un nouvel endpoint dédié.

**Backend (`apps/api`)** : séparation en deux endpoints sur `tours.controller.ts`/`tours.service.ts` :
- `GET /tours/listing/:listingId` — inchangé, utilisé par l'éditeur (`apps/360/editor/[listingId]`), retourne le tour quel que soit son statut (DRAFT/PROCESSING/PUBLISHED/ARCHIVED).
- `GET /tours/listing/:listingId/public` — nouveau, utilisé par la page de consultation publique, renvoie 404 si le tour n'est pas `PUBLISHED`.

**CTA** (`apps/web/src/app/listings/[id]/page.tsx`) : les 2 liens "Visite virtuelle 3D" (hero + sidebar) pointent vers `${NEXT_PUBLIC_TOUR360_URL}/tour/${listing.id}`, en `target="_blank" rel="noopener noreferrer"`.

## Décisions techniques
- **Endpoint public séparé plutôt que filtre conditionnel sur l'existant** : l'éditeur et la page publique consommaient le même endpoint ; ajouter un filtre par statut directement dessus aurait cassé la capacité de l'éditeur à voir des tours non publiés. Un second endpoint garde les deux cas d'usage indépendants et explicites.
- **Retrait complet des dépendances plutôt que conservation "au cas où"** : confirmé par grep qu'aucun autre code d'`apps/web` n'utilisait Anthropic/R3F/Three.js.

## Comment tester
```bash
cd apps/api && npx tsc --noEmit && npx jest --config ./test/jest-e2e.json
cd apps/web && npx tsc --noEmit    # seule erreur attendue : pe/page.tsx:131 (préexistante, hors scope)
cd apps/360 && npx tsc --noEmit
```
Manuel : ouvrir `/listings/[id]` sur `apps/web`, cliquer "Visite virtuelle 3D" (hero et sidebar) → doit ouvrir `apps/360/tour/[listingId]` dans un nouvel onglet. Un tour non publié doit renvoyer une page "non disponible", pas une erreur ni les données.

## Écarts avec les specs / limitations connues
- **Sécurité pré-existante remontée, non corrigée ici (hors scope)** : `apps/api/src/tours/tours.controller.ts` — toutes les mutations (`POST/PATCH/DELETE` hotspots, sessions) sont accessibles sans authentification. Un visiteur anonyme peut créer/modifier/supprimer des hotspots de n'importe quel tour. Ajouté au `ROADMAP.md` comme item de sécurité séparé (Broken Access Control, OWASP A01).
- **À valider côté produit (non corrigé)** : `TourResponseDto.listing` expose `address` (adresse exacte) et `features` à un visiteur anonyme sur la route publique — à confirmer si c'est le comportement voulu ou s'il faut restreindre les champs exposés.
- `apps/web/src/app/pe/page.tsx:131` — erreur TS préexistante et sans rapport, détectée pendant la vérification, non corrigée (hors scope).

## Suite
- Sécuriser les mutations `tours.controller.ts` (JwtAuthGuard).
- Décision produit sur les champs exposés par la route publique.
- Corriger `pe/page.tsx:131` séparément.
- Continuer Epic A (`IMPLEMENTATION_STRATEGY.md`) : A2 (Mapbox), A3 (RBAC), A5 (extensions.sql), A6 (endpoints manquants).
