# A6 — GET /listings/saved et GET /listings/:id/similar — 2026-07-03

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic A (dernier item). Deux endpoints manquants identifiés lors de l'audit du 2026-07-03 : hydrater les favoris au login, et afficher des biens comparables sur la fiche annonce (section déjà maquettée avec des mocks).

## Ce qui a changé
- `apps/api/src/listings/listings.controller.ts`/`listings.service.ts` :
  - `GET /listings/saved` (JWT requis) — favoris de l'utilisateur connecté via `SavedListing`, `@Get('saved')` déclaré avant `@Get(':id')` pour éviter un conflit de routing.
  - `GET /listings/:id/similar` (public) — jusqu'à 4 biens même ville / prix ±20%, exclut le bien lui-même et les `DRAFT`, 404 si le bien de référence n'existe pas ou est `DRAFT`.
- `apps/web/src/lib/api.ts` — `getSaved()`, `getSimilar(id)`.
- `apps/web/src/store/app.store.ts` — `hydrateFavorites()`, déclenchée au montage (`AuthProvider`, si token déjà présent) et après login/register (`AuthModal`).
- `apps/web/src/app/listings/[id]/page.tsx` — section "Biens similaires" préexistante (mocks) branchée sur l'API réelle.

## Décisions techniques
- **Pas de pagination cursor sur `/saved`** malgré la convention projet (keyset partout ailleurs) : justifié et documenté — volume borné par la contrainte unique `[userId, listingId]`, pas de scénario réaliste de centaines de favoris par utilisateur. À re-challenger si un back-office affichant les favoris de tous les utilisateurs voit le jour.
- **`findSimilar` vérifie le statut du listing de référence indépendamment de `findOne`** (nouvelle requête `findFirst` dédiée) plutôt que de modifier `findOne` partagé — évite d'affecter les autres appelants de `findOne` qui ont besoin de voir des listings `DRAFT` (ex. le propriétaire consultant sa propre annonce).
- **Fallback mocks gaté en développement uniquement** (`process.env.NODE_ENV !== 'production'`) : en prod, un échec de `GET /listings/:id` déclenche `notFound()` (vraie page 404 Next.js) plutôt que d'afficher une annonce fictive comme si elle était réelle — trouvé en revue, jugé trop risqué pour un SaaS immobilier de laisser un tel comportement en prod (annonce trompeuse).

## Comment tester
```bash
cd apps/api && npx jest --config ./test/jest-e2e.json listings-saved listings-similar   # 14/14
```
Manuel : se connecter, mettre un bien en favori, recharger la page → le favori doit persister (hydraté depuis `/saved`). Ouvrir une fiche annonce → section "Biens similaires" doit montrer des biens réels de la même ville/gamme de prix.

## Écarts avec les specs / limitations connues
- Aucun mécanisme de retry/notification si `hydrateFavorites()` échoue silencieusement — acceptable pour l'instant (état favoris local optimiste conservé), à revisiter si les favoris deviennent une fonctionnalité plus critique.
- Dette pré-existante remontée (hors scope, déjà trackée) : fallback `JWT_SECRET` en dur dans `jwt.strategy.ts`.

## Suite
Epic A (`IMPLEMENTATION_STRATEGY.md`) terminé. Prochaines étapes possibles : Epic B (marketplace grand public), Epic C (espace agent), Epic D (Private Equity investisseur) — voir `IMPLEMENTATION_STRATEGY.md` pour le détail complet.
