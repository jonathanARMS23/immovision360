# D1 — Dashboard investisseur PE complet — 2026-07-03/04

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic D (premier item, le plus gros apport du mockup Claude Design). Le dashboard `/pe` existant était presque entièrement mocké : KPIs, graphe NAV 12 mois, événements, répartition du portefeuille et table d'investissements étaient tous des données statiques.

## Ce qui a changé

**Migration Prisma** (`20260703221454_pe_dashboard_history`, appliquée sur Supabase) :
- Nouvelle table `PortfolioSnapshot` (historique NAV/IRR/performance par investisseur).
- `Investment` enrichi : `totalDistributed`, `activatedAt`, `exitedAt`.
- `DealUpdate.type` converti de `String` libre vers l'enum `DealUpdateType` (CALL_OF_FUNDS/DISTRIBUTION/SHAREHOLDERS_MEETING/CONSTRUCTION_UPDATE/REPORT/OTHER), `scheduledAt`/`amount` ajoutés.
- **4 lignes de données réelles préservées** pendant la conversion enum (mapping explicite `fundraising→CALL_OF_FUNDS`, `construction→CONSTRUCTION_UPDATE`), pas de perte.

**Backend** (`apps/api/src/investments/`) :
- `GET /investments/portfolio-summary` — ajoute `totalDistributed` (réel, plus mocké), insère un `PortfolioSnapshot` à chaque appel.
- `GET /investments/portfolio-history` (nouveau) — historique des snapshots, trié chronologique.
- `GET /investments/upcoming-events` (nouveau) — `DealUpdate` planifiés des deals où l'investisseur a un investissement `ACTIVE`.
- Isolation stricte par investisseur sur les 3 (JWT → `@CurrentUser()` → `investorId`), même pattern que `GET /listings/saved`.

**Frontend** (`apps/web/src/app/pe/page.tsx`, `apps/web/src/lib/api.ts`) :
- `adaptInvestment()` + `investmentsApi.getMy/getSummary/getHistory/getUpcomingEvents`.
- 4 KPIs branchés sur les données réelles.
- Graphe NAV branché sur l'historique réel, avec état "historique en cours de constitution" si moins de 2 points (pas de données de remplacement).
- Timeline "Prochains événements" branchée sur les vraies données, icônes/couleurs mappées sur l'enum `DealUpdateType`.
- Répartition du portefeuille calculée depuis les vrais investissements (montant investi par type de deal), plus des pourcentages fixes.
- Table investissements branchée sur `GET /investments/my`, état vide propre.

## Décisions techniques
- **Snapshot enregistré à chaque appel de `portfolio-summary`, pas de cron** : décision actée avec Jonathan pour éviter de construire une infra de planification (cron/worker) qui n'existe pas encore. L'historique s'accumule naturellement avec l'usage réel de la plateforme. Risque d'abus (un `GET` qui écrit) borné par le rate limiter global existant (60 req/min/utilisateur, tracké par JWT). Backlog : rendre idempotent/à delta plutôt que systématique si le volume devient un problème.
- **`CONSTRUCTION_UPDATE` ajouté comme valeur d'enum dédiée** plutôt que généralisé en `OTHER` : décision produit, les mises à jour de chantier sont probablement récurrentes pour des deals de promotion immobilière.
- **Pas de fausses données en production** sur les 5 blocs personnels du dashboard (KPIs, graphe, événements, allocation, table) : chaque échec d'API retombe sur un état vide/explicite, jamais sur des mocks présentés comme réels — cohérent avec la politique actée sur la fiche annonce (`getSimilar`).
- **Deal flow (liste des deals disponibles) gardé sur un fallback mocké** : ce sont des opportunités marketing publiques, pas des données personnelles de l'investisseur, donc pas concerné par la politique "pas de fausses données perso". À harmoniser plus tard par cohérence.

## Comment tester
```bash
cd apps/api && npx jest --config ./test/jest-e2e.json portfolio-summary portfolio-history-upcoming-events   # 21/21
cd apps/web && npx vitest run && npm run build
```
Manuel : se connecter en tant qu'investisseur avec des investissements existants → `/pe` doit afficher des KPIs réels. Rafraîchir plusieurs fois → le graphe NAV doit accumuler des points au fil des appels.

## Écarts avec les specs / limitations connues
- Le graphe NAV sera vide/plat au lancement (nouvelle plateforme, pas d'historique rétroactif) — comportement voulu, pas un bug.
- Les `DealUpdate` du seed n'ont pas de `scheduledAt` → la timeline "Prochains événements" sera vide en dev tant qu'aucune donnée de démo n'est ajoutée avec une date future.
- Hors scope, déjà tracké : fallback `JWT_SECRET` en dur (remonté à nouveau lors de cette revue, toujours pas corrigé).

## Suite
- Rendre l'écriture de `PortfolioSnapshot` idempotente/à delta (backlog, non urgent).
- Ajouter des `DealUpdate` de démo avec `scheduledAt` futur si une démo doit montrer la timeline peuplée.
- Continuer Epic D : D2 (page détail deal `/pe/[id]`), D3 (modal souscription), D4 (KYC), D5 (documents).
