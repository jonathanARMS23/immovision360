# Hotfix — GET /search 500 + désynchronisation DTO CreateDealDto — 2026-07-03

## Contexte
Bug critique découvert pendant le pilote ADA de la feature rate-limiting (A4) : `apps/api/src/search/search.service.ts` référençait un champ Prisma `promoteur` inexistant sur le modèle `Deal`, faisant planter `GET /search` en 500 de façon systématique. Le diagnostic a montré que le DTO `CreateDealDto` était plus largement désynchronisé du schéma réel (6 champs, pas juste 1).

## Ce qui a changé
- `apps/api/src/search/search.service.ts` — clause `where.OR` invalide sur `promoteur` **retirée** (pas renommée : chercher un `contains` texte sur un UUID `promoterId` scalaire n'a aucun sens fonctionnel, et aucune relation Prisma vers un modèle promoteur n'existe pour permettre une recherche par nom).
- `apps/api/src/deals/dto/create-deal.dto.ts` — renommage complet pour matcher `schema.prisma` : `irr→expectedIrr`, `moic→expectedMoic`, `duration→durationMonths`, `totalAmount→targetAmount`, `raisedPct→raisedAmount` (⚠️ changement sémantique : pourcentage 0-100 → montant absolu), `aiScore→aiDealScore`, `promoteur→promoterId` (`@IsString`→`@IsUUID`, validation renforcée).
- `apps/web/src/lib/api.ts`, `apps/web/src/components/home/PETeaser.tsx`, `apps/web/src/types/index.ts` — adaptés pour consommer `raisedAmount`/`targetAmount` et recalculer le pourcentage d'affichage à la volée (`Math.round((raisedAmount / targetAmount) * 100)`), pour ne pas casser les barres de progression PE.
- Nouveaux tests : `apps/api/test/search-hotfix.e2e-spec.ts`, `apps/api/test/deals-hotfix.e2e-spec.ts`.

## Décisions techniques
- **Retirer plutôt que renommer** la clause de recherche par promoteur dans `search.service.ts` : elle n'a jamais fonctionné (crash systématique), donc rien n'est perdu fonctionnellement. Une vraie recherche par nom de promoteur nécessiterait d'ajouter une relation Prisma — backlog, pas ce hotfix.
- **Étendu au-delà du seul champ `promoteur`** après diagnostic : les 6 autres champs du DTO étaient déjà désynchronisés (confirmé cohérent avec `prisma/seed.ts` qui utilisait déjà les bons noms). Corriger l'un sans les autres aurait laissé un DTO à moitié cassé.
- **Frontend corrigé dans la foulée** (pas différé) : la revue de code a identifié que déployer le renommage backend seul casserait silencieusement l'affichage des barres de progression PE (`DealCard`, page `/pe`, teaser home) — jugé trop risqué à laisser en dette, corrigé avant de considérer le hotfix terminé.

## Comment tester
```bash
cd apps/api && npx jest --config ./test/jest-e2e.json search-hotfix deals-hotfix
# 17/17 attendu
cd apps/web && npx tsc --noEmit
# aucune nouvelle erreur dans les fichiers touchés (2 erreurs préexistantes sans rapport subsistent, voir ROADMAP)
```

## Écarts avec les specs / limitations connues
- Recherche de deals par nom de promoteur non implémentée (n'a jamais marché) — backlog si besoin produit confirmé.
- `apps/api/src/deals/deals.service.ts:34` contient un double cast `as unknown as` qui a permis à cette dérive DTO/schéma de passer inaperçue de `tsc` — pas corrigé dans ce hotfix (hors diff), mais identifié comme cause racine. À retirer en suivi maintenant que les noms concordent.
- La suite e2e complète a un problème d'isolation : les nouveaux specs (`search-hotfix`, `deals-hotfix`) consomment une partie du quota du rate limiter global (60 req/min/IP, partagé sur tout le process Jest) avant que `throttling.e2e-spec.ts` ne s'exécute, causant des timeouts quand tous les tests tournent ensemble. Pas une régression fonctionnelle de l'app — dette de test infra.
- 2 erreurs TS préexistantes et sans rapport détectées dans `apps/web` pendant la vérification : `src/app/pe/page.tsx:131` et `src/components/virtual-tour/HotspotDetailPanel.tsx:100` (`TS2322 ... not assignable to 'never'`).

## Suite
- Retirer le cast `as unknown as` dans `deals.service.ts:34`.
- Résoudre l'isolation des tests e2e (limiter la fenêtre de rate limit en environnement de test, ou isoler `throttling.e2e-spec.ts` dans son propre run Jest).
- Corriger les 2 erreurs TS préexistantes dans `apps/web` (hors scope, à part).
- Continuer l'Epic A d'`IMPLEMENTATION_STRATEGY.md` (A1, A2, A3, A5, A6).
