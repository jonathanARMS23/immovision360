# D4 — Flow KYC investisseur — 2026-07-04/05

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic D (dernier item). `role: PE_INVESTOR` suffisait seul à souscrire à un investissement — aucune vérification d'identité n'était requise, malgré `User.kycStatus` et `KycDocument` déjà modélisés en base depuis les specs d'origine.

## Ce qui a changé

**Backend** (`apps/api/src/kyc/`, nouveau module) :
- `POST /kyc/documents` — soumission d'un document (`type`, `fileUrl`), `userId` dérivé du JWT. Passe `kycStatus` de `NONE` à `PENDING` si c'est la première soumission.
- `GET /kyc/status` — statut + documents de l'utilisateur connecté.
- `PATCH /kyc/documents/:id/review` (`ADMIN` uniquement) — approuve/rejette un document ; recalcule automatiquement `kycStatus` : `VERIFIED` si (ID_CARD ou PASSPORT) + PROOF_ADDR sont `APPROVED`.
- `KycGuard` (nouveau, `apps/api/src/common/guards/`) appliqué sur `POST /investments` (`JwtAuthGuard, RolesGuard, KycGuard`) : bloque (403) tout `PE_INVESTOR` dont `kycStatus !== VERIFIED`, en rechargeant le statut depuis la base (pas depuis le JWT, qui peut être périmé).

**Frontend** :
- `kycApi.getStatus/submitDocument` ajoutés à `apps/web/src/lib/api.ts`.
- Section "Vérification d'identité (KYC)" dans l'onglet Paramètres de `/pe` : statut, documents soumis, formulaire de soumission.
- `InvestModal.tsx` distingue les deux 403 possibles (rôle insuffisant vs KYC non vérifié) et propose un lien vers la section KYC dans le second cas.

## Décisions techniques
- **Validation manuelle par un admin, pas de provider tiers** (Onfido/Stripe Identity) : le champ `onfidoCheckId` existe en base (intention d'origine) mais reste inutilisé — décision produit pour un MVP rapide sans dépendance tierce ni secrets à gérer.
- **Statut KYC global sur `User`**, pas par deal : cohérent avec le schéma existant, un investisseur vérifié une fois peut investir dans n'importe quel deal.
- **Seul `POST /investments` est gaté** — `GET /deals` reste public (découverte/marketing ouverte à tous).
- **Auto-transition `VERIFIED → REJECTED` restreinte aux refus explicites** (trouvé et corrigé en revue) : si un document d'identité ou de domicile est activement rejeté par un admin, `kycStatus` passe à `REJECTED`. Si la combinaison complète se perd pour une autre raison (document encore en attente, ou futur statut `EXPIRED`), le statut retombe sur `PENDING`, pas `REJECTED` — éviter de bloquer rétroactivement et silencieusement un investisseur déjà vérifié sur un refus qui n'a jamais eu lieu.
- **`fileUrl` validé en `@IsUrl({protocols: ['https']})`** (ajouté en revue) : défense en profondeur, empêche des schemes exotiques (`javascript:`, chemins locaux) même si aucun fetch serveur n'a lieu actuellement sur ce champ.
- **Pas d'upload de fichier binaire** : `fileUrl` est une URL fournie telle quelle par le client, même pattern que les photos de listing existantes.

## Comment tester
```bash
cd apps/api && npx jest --config ./test/jest-e2e.json kyc investments   # 31/31
```
Manuel : soumettre un document KYC depuis `/pe` > Paramètres, faire approuver les deux documents requis via un compte admin (`PATCH /kyc/documents/:id/review`), vérifier que `POST /investments` devient accessible.

## Écarts avec les specs / limitations connues
- **Pas de champ `reviewedBy`** sur `KycDocument` : aucune traçabilité de quel admin a statué sur un document. Lacune identifiée pour un flow réglementaire (conformité AML/LCB-FT), à corriger avant une vraie mise en prod investisseurs.
- **Pas de vrai pipeline d'upload de fichier** (Supabase Storage ou équivalent) — cohérent avec le reste du codebase actuel, mais à construire avant que ce flow soit utilisable par de vrais utilisateurs avec de vrais documents.
- Dette hors scope remontée à nouveau : fallback `JWT_SECRET` en dur.

## Suite
Epic D (`IMPLEMENTATION_STRATEGY.md`) terminé (D1-D5). Prochaines étapes possibles : ajouter `reviewedBy` (audit trail KYC), construire un vrai pipeline d'upload de fichier, ou entamer un nouvel Epic (B, C, ou infra).
