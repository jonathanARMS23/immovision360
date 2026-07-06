# D4 — Traçabilité admin sur review KYC (`reviewedBy`) — 2026-07-05

## Contexte
Item backlog issu de la revue de la feature D4 (flow KYC investisseur, voir
`docs/features/d4-kyc-flow.md` § « Écarts / limitations » et `ROADMAP.md` Epic D).

Le modèle `KycDocument` traçait la **date** de review (`reviewedAt`) mais pas
**quel admin** avait statué. Or `PATCH /kyc/documents/:id/review` fait transiter
un document vers `APPROVED`/`REJECTED` et recalcule le `kycStatus` de
l'investisseur — décision à fort enjeu réglementaire (conformité AML/LCB-FT) qui
doit être imputable à un opérateur nommé. Lacune bloquante avant une vraie mise
en production investisseurs.

## Ce qui a changé

**Schema Prisma** (`apps/api/prisma/schema.prisma`) :
- `KycDocument.reviewedBy String?` — uuid nullable, FK vers `User.id`.
- Nouvelle relation nommée `KycReviewer` (`reviewer User?`) en plus de la
  relation propriétaire existante, renommée `KycOwner` (Prisma exige des noms
  explicites dès qu'il y a deux relations entre les mêmes modèles).
- Côté `User` : back-relation `reviewedKycDocs KycDocument[] @relation("KycReviewer")`.
- Index `@@index([reviewedBy])`.

**Migration** (`apps/api/prisma/migrations/20260705104022_kyc_reviewed_by/`) :
purement additive — `ADD COLUMN "reviewedBy" TEXT` (nullable), index, FK
`ON DELETE SET NULL`. Aucune donnée existante touchée, aucune valeur par défaut
rétroactive.

**Backend** (`apps/api/src/kyc/`) :
- `KycController.review` reçoit désormais `@CurrentUser()` et passe `user.id` au
  service.
- `KycService.reviewDocument(documentId, dto, reviewerId)` renseigne
  `reviewedBy: reviewerId` en même temps que `reviewedAt` à chaque transition.
- `reviewedBy` est **exposé dans la réponse** du endpoint admin
  `PATCH /kyc/documents/:id/review` (entité retournée telle quelle).
- `KycService.getStatus` **retire** `reviewedBy` des documents renvoyés à
  l'investisseur (voir décision ci-dessous).

**Tests** :
- `apps/api/src/kyc/kyc.service.spec.ts` (nouveau, unit, Prisma mocké) :
  `reviewedBy` renseigné sur APPROVED et sur REJECTED, `NotFoundException` si
  document absent, création sans `reviewedBy`.
- `apps/api/test/kyc.e2e-spec.ts` (étendu) : `reviewedBy === adminId` sur
  VERIFIED (réponse + DB), sur REJECTED explicite (réponse + DB), `null` si
  jamais review, et non-exposition de `reviewedBy` sur `GET /kyc/status`.

## Décisions techniques
- **`reviewedBy` exposé côté admin, masqué côté investisseur.** Le endpoint
  `PATCH .../review` (ADMIN uniquement) le renvoie ; `GET /kyc/status`
  (investisseur propriétaire) l'omet volontairement — l'identité de l'admin
  réviseur est une donnée interne de conformité, need-to-know admins. Le front
  (`apps/web/src/app/pe/page.tsx`, interface `KycDocument` de
  `apps/web/src/lib/api.ts`) ne consomme que `id/type/status/fileUrl` : **aucune
  modification front nécessaire**, et on évite d'introduire une fuite d'info
  vers l'investisseur.
- **FK `ON DELETE SET NULL`** : si un compte admin est supprimé, le document KYC
  et sa décision (statut) sont conservés, seul le pointeur vers le réviseur est
  nettoyé — on ne casse pas l'historique du document.
- **Relations Prisma nommées** (`KycOwner`/`KycReviewer`) : contrainte technique
  Prisma pour deux relations `User`↔`KycDocument`. Renommage sans impact runtime
  (les noms de relation ne changent pas le SQL ni les colonnes).
- **Migration additive nullable** : les documents review avant cette feature
  restent `reviewedBy = null` (trace admin inconnue pour l'historique
  antérieur), ce qui est correct — on ne fabrique pas de fausse imputation.
- **Pas de `any` TypeScript** ; strip via destructuring typé
  (`Omit<KycDocument, 'reviewedBy'>`).

## Comment tester
```bash
cd apps/api
npm run test                                              # unit (dont kyc.service.spec)
npx jest --config ./test/jest-e2e.json kyc                # e2e KYC
```
Manuel : approuver un document via un compte ADMIN
(`PATCH /kyc/documents/:id/review` avec `{ "status": "APPROVED" }`) → la réponse
contient `reviewedBy = <id admin>`. Appeler `GET /kyc/status` avec le compte de
l'investisseur → les documents n'ont pas de champ `reviewedBy`.

## Écarts avec les specs / limitations connues
- Pas de champ `reviewedAt`/`reviewedBy` historisé multi-décisions : une seule
  dernière décision est tracée par document (écrasement si un admin re-statue).
  Un vrai journal d'audit (append-only) serait la suite pour une conformité
  complète.
- `reviewedBy` non exposé dans un éventuel back-office admin (aucun n'existe
  encore) — seul le retour du PATCH le fournit aujourd'hui.
- Documents review avant cette migration : `reviewedBy = null` (non
  rétro-actif).

## Suite
Backlog D4 clos. Suites possibles : journal d'audit append-only des reviews KYC,
back-office admin listant les documents avec leur réviseur, vrai pipeline
d'upload de fichier.
