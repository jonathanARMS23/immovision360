# D2 — Page détail deal `/pe/[id]` — 2026-07-04

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic D. `GET /deals/:id` existait déjà mais ne retournait ni les documents du deal, ni de breakdown du score IA. Aucune page frontend ne consommait cet endpoint (seul `/pe` liste les deals).

## Ce qui a changé

**Migration Prisma** (`20260704061105_deal_score_breakdown`, purement additive, appliquée sur Supabase) : 4 colonnes sur `Deal` — `locationScore`, `valuationScore`, `promoterScore`, `marketRiskScore` (`Decimal(3,2)?`, même échelle 0-5 que `aiDealScore` existant).

**Backend** (`apps/api/src/deals/`) :
- `GET /deals/:id` retourne désormais `documents` (filtré `where: { isPublic: true }` **côté Prisma**, pas post-fetch — critique puisque l'endpoint est public sans guard) et les 4 champs de breakdown.

**Frontend** :
- `dealsApi.getById(id)` ajouté à `apps/web/src/lib/api.ts`.
- Nouvelle page `apps/web/src/app/pe/[id]/page.tsx` : hero, gauge de progression de levée, métriques (IRR/MOIC/durée/ticket), breakdown score IA, onglets Vue d'ensemble/Documents/Q&A, CTA "Investir" désactivé (scope D3), 404 via `notFound()`.

## Décisions techniques
- **Sémantique `isPublic` sur `DealDocument` validée par cohérence** avec `seed.ts` (le document sensible `offering_memorandum` y est déjà `isPublic: false`) plutôt que redemandée — pas une vraie divergence produit.
- **Filtrage documents dans le `where` Prisma**, pas en mémoire après fetch : défense en profondeur sur un endpoint public sans authentification.
- **Q&A reporté** : onglet placeholder "Fonctionnalité à venir", pas de modèle `DealQuestion` créé (décision produit du 2026-07-04 — chantier à part si confirmé).
- **CTA Investir visible mais désactivé**, sans logique de souscription : scope volontairement limité, D3 branchera `POST /investments` (déjà existant).
- **Breakdown masqué si les 4 sous-scores sont `null`** (pas encore peuplés) : fallback sur le score global si disponible, section entièrement masquée sinon — pas de fausses barres à 0%.

## Comment tester
```bash
cd apps/api && npx jest --config ./test/jest-e2e.json deals   # 14/14
cd apps/web && npx tsc --noEmit && npx vitest run && npm run build
```

## Écarts avec les specs / limitations connues
- **Bug corrigé en revue** : le score global s'affichait en `/10` alors qu'`aiDealScore` est documenté 0-5 dans `CreateDealDto` — corrigé en `/5`.
- **Colonnes de breakdown jamais peuplées** (ni seed, ni DTO de création) : la section "breakdown" ne s'affichera jamais tant que ces données ne sont pas produites côté admin/scoring IA — dégradation propre vers le score global en attendant, mais fonctionnellement la feature "breakdown" est dormante.
- Nettoyage au passage : `apps/web/tsconfig.json` référençait encore `@react-three/fiber` (types), reliquat de la suppression du viewer 360 en A1 — retiré.

## Suite
- D3 : brancher le CTA "Investir" sur `POST /investments` (existant).
- Peupler les 4 colonnes de breakdown (seed + DTO de création de deal) pour activer réellement la feature.
- Spécifier et implémenter le Q&A si le besoin est confirmé.
