# DB — Nettoyage pollution de test & fixtures de seed manquantes

## Contexte
Revue globale du **2026-07-06**. Deux problèmes détectés sur la base Supabase réelle (`apps/api`, Prisma/Postgres distant) :

1. **Pollution de test** : la table `pe.deals` contenait **147 lignes** alors que le seed n'en crée que **3**. Les 144 excédentaires étaient des artefacts laissés par des suites e2e qui tapent la base réelle sans nettoyer derrière elles.
2. **Seed incomplet** : `prisma/seed.ts` ne couvrait pas les features livrées récemment (offre inline B7, lead d'estimation E1, KYC révisé, historique NAV du dashboard PE) — un testeur manuel ne voyait que des états vides.

## Ce qui a été nettoyé

Diagnostic read-only avant suppression (pour ne supprimer QUE les artefacts) :

| Catégorie | Avant |
|---|---|
| `Deal` total | 147 |
| `title` commençant par `"Test Deal -"` | **144** (dont `Test Deal - Regression Hotfix` ×124, `Test Deal - RolesGuard` ×20) |
| Autres titres contenant « Test » | 0 |
| Enfants liés (`Investment` / `DealDocument` / `DealUpdate`) aux deals de test | 0 / 0 / 0 |
| Deals du seed (`22222222-…-0000000000001..3`) présents | 3 / 3 |
| Deals restants (ni seed ni « Test Deal - ») | 0 |

Suppression ciblée dans une transaction (enfants d'abord — `Investment` n'a **pas** de cascade `onDelete` sur `Deal`, seuls `DealDocument`/`DealUpdate` cascadent) sur le filtre exact `title startsWith "Test Deal -"`.

**Résultat : 144 lignes supprimées → `Deal` total = 3** (les 3 du seed, intacts). Aucune ligne hors-pattern touchée.

## Correction des e2e (empêcher la récidive)

Deux suites créaient de vrais deals via `POST /deals` (endpoint réel → insertion en base) sans les supprimer :

- **`test/roles-guard.e2e-spec.ts`** — le POST admin autorisé crée un `Test Deal - RolesGuard` par run ; l'`afterAll` ne supprimait que les users.
- **`test/deals-hotfix.e2e-spec.ts`** — le POST valide crée un `Test Deal - Regression Hotfix` par run ; même problème.

Ajout dans chaque `afterAll` d'un nettoyage par **titre exact** (supprime aussi les éventuels reliquats de runs précédents), enfants `Investment` supprimés avant les deals (pas de cascade).

**Vérification des autres suites** (`grep "Test Deal" / "prisma.deal.create"` sur `test/`) : `investments.e2e-spec.ts`, `deals.e2e-spec.ts`, `portfolio-summary.e2e-spec.ts`, `portfolio-history-upcoming-events.e2e-spec.ts` nettoient déjà correctement leurs deals par id en `afterAll` — aucune correction nécessaire.

## Ce qui a été ajouté au seed (`prisma/seed.ts`)

Toutes les fixtures utilisent un **id fixe + `upsert`** → idempotence garantie (vérifiée : 2 runs consécutifs donnent des counts identiques).

- **Offre inline (B7)** — `ContactRequest` `id=cccccccc-…001`, `source=OFFER`, `offerAmount=1 180 000€`, `listingId=L1` (Paris Triangle d'Or, SALE), rattaché à `buyer1`.
- **Lead d'estimation (E1)** — `ContactRequest` `id=cccccccc-…002`, `source=ESTIMATE`, `listingId=null`, `metadata` JSON crédible (Nantes, appartement 78 m² 4 pièces, DPE C, fourchette 328k–372k, médiane 350k, prix/m² 4 487).
- **KYC révisé** — `KycDocument` `id=dddddddd-…001` pour `investor1`, `type=ID_CARD`, `status=APPROVED`, `reviewedBy=admin.id`, `reviewedAt=2025-12-11`.
- **Historique NAV** — 4 `PortfolioSnapshot` (`id=eeeeeeee-…001..004`) pour `investor1`, dates étalées (fév.→juin 2026), NAV progressive cohérente avec ses investissements (75k puis 175k investis ; NAV finale 181 950€ = 78 750 + 103 200, cohérente avec les `nav` de ses `Investment`).

## Comment tester
```bash
cd apps/api
npx prisma db seed          # doit se terminer sans erreur, idempotent
```
Vérification des counts (base réelle, `DATABASE_URL` de `.env`) :
- `Deal` total = 3 · `Deal` "Test Deal -" = 0
- `ContactRequest` avec `offerAmount` ≥ 1 · `source=ESTIMATE` ≥ 1
- `KycDocument` avec `reviewedBy` ≥ 1 · `PortfolioSnapshot` ≥ 2

## Résultat de la vérification finale
| Métrique | Attendu | Obtenu |
|---|---|---|
| `Deal` total | sain (3) | **3** |
| `Deal` "Test Deal -" | 0 | **0** |
| `ContactRequest.offerAmount != null` | ≥ 1 | **1** |
| `ContactRequest.source = ESTIMATE` | ≥ 1 | **1** |
| `KycDocument.reviewedBy != null` | ≥ 1 | **1** |
| `PortfolioSnapshot` | ≥ 2 | **4** |

## Écarts / limitations connues
- Idempotence du reste du seed : les blocs `createMany` sans contrainte unique (rooms tour1, hotspots, AI messages, tour session) ne sont pas strictement idempotents (ré-exécution → possibles doublons). Hors périmètre de cette tâche ; à traiter séparément si besoin.
- Le nettoyage e2e supprime par titre exact — suffisant tant que ces titres restent des constantes de test dédiées.

## Suite
- (Optionnel) Rendre le reste du seed pleinement idempotent (ids fixes + upsert sur les `createMany` restants).
- (Optionnel) Envisager une base e2e isolée plutôt que la base réelle pour éliminer tout risque de pollution futur.
