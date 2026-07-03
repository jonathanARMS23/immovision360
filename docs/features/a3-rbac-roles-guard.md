# A3 — RolesGuard générique + RBAC sur POST /deals — 2026-07-03

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic A. `User.role` existait déjà en base (enum `UserRole`: BUYER/SELLER/AGENT/PROMOTER/PE_INVESTOR/ADMIN) mais rien ne l'enforçait — n'importe quel utilisateur authentifié pouvait appeler `POST /deals`, censé être réservé aux admins.

## Ce qui a changé
- `apps/api/src/common/decorators/roles.decorator.ts` — `ROLES_KEY` + `Roles(...roles: UserRole[])`, documenté (JSDoc précisant l'ordre de guards requis et le comportement fail-open).
- `apps/api/src/common/guards/roles.guard.ts` — `RolesGuard`, générique (`Reflector.getAllAndOverride`, ne référence aucun contrôleur spécifique), lève `ForbiddenException` (403) si le rôle ne correspond pas.
- `apps/api/src/deals/deals.controller.ts` — `POST /deals` : `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(UserRole.ADMIN)`.
- Nouveau test : `apps/api/test/roles-guard.e2e-spec.ts`.
- Correction annexe : `apps/api/test/deals-hotfix.e2e-spec.ts` — le token admin de test n'avait pas `role: UserRole.ADMIN` explicite dans son upsert Prisma (tombait sur le défaut `BUYER`), ce qui cassait 5 tests de validation DTO (ils recevaient 403 avant d'atteindre la validation). Corrigé pour réutiliser le pattern de `roles-guard.e2e-spec.ts`.

## Décisions techniques
- **Guard générique dès le départ**, pas couplé à `deals` : `getAllAndOverride([handler, class])` permet un `@Roles()` au niveau méthode ou classe, réutilisable pour tout futur endpoint (agent, investments, etc.).
- **`ForbiddenException` (403) plutôt que `return false`** : NestJS retournerait un 403 générique dans les deux cas, mais lever explicitement l'exception permet un message d'erreur clair.
- **Ordre des guards `JwtAuthGuard` puis `RolesGuard`** : garantit 401 (non authentifié) avant 403 (authentifié mais pas autorisé) — documenté explicitement pour éviter qu'un futur usage inverse l'ordre.
- **Fail-open documenté plutôt que changé** : c'est le pattern NestJS standard (le guard seul ne restreint rien, c'est `@Roles(...)` qui restreint) — corriger via documentation (JSDoc + commentaire) plutôt que changer la logique, pour rester sur un pattern connu tout en éliminant le risque d'oubli silencieux.

## Comment tester
```bash
cd apps/api && npx jest --config ./test/jest-e2e.json roles-guard   # 9/9
cd apps/api && npx jest --config ./test/jest-e2e.json               # suite complète, seuls les 2 échecs préexistants connus doivent subsister
```

## Écarts avec les specs / limitations connues
- **Fail-open par design** : un endpoint avec `@UseGuards(JwtAuthGuard, RolesGuard)` mais sans `@Roles(...)` reste accessible à tout utilisateur authentifié, quel que soit son rôle. Documenté, pas un bug — mais à garder en tête en ajoutant de nouveaux endpoints protégés.
- **Un seul cas d'usage réel appliqué pour l'instant** (`POST /deals`) — les endpoints `investments`/`agent` mentionnés dans le scope initial n'ont pas encore de besoin RBAC concret (le module agent n'existe pas encore, Epic C).
- Dette pré-existante remontée (hors scope) : `jwt.strategy.ts` a un fallback `'fallback-secret'` en dur si `JWT_SECRET` n'est pas défini — même limite déjà notée lors du hotfix rate-limiting.

## Suite
- Appliquer `@Roles(...)` aux futurs endpoints sensibles au fur et à mesure (agent, investments) plutôt que rétroactivement.
- Ticket séparé : supprimer le fallback `JWT_SECRET` en dur (throw au boot si absent).
- Continuer Epic A (`IMPLEMENTATION_STRATEGY.md`) : A5 (extensions.sql), A6 (endpoints manquants).
