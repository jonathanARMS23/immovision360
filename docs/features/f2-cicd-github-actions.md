# F2 — CI/CD GitHub Actions

## Contexte
Epic F2 (`IMPLEMENTATION_STRATEGY.md`) : mettre en place l'intégration et le
déploiement continus du monorepo (apps/api NestJS, apps/web + apps/360 Next.js).
Deux workflows avaient été ébauchés (`.github/workflows/ci.yml`, `deploy.yml`)
par un agent précédent, sans vérification ni doc. Cette tâche les finalise :
cohérence avec le monorepo réel, compromis e2e/DB explicite, déploiement
non bloquant tant que les secrets ne sont pas configurés.

## Workflows

### `ci.yml` — sur PR (dev/staging/main) et push (dev)
- **`changes`** : `dorny/paths-filter` détecte quelles apps sont impactées
  (`apps/api/**`, `apps/web/**`, `apps/360/**`, + fichiers racine). Chaque job
  applicatif ne tourne que si son app a changé.
- **`api`** : `npm ci` (workspaces) → `prisma generate` → lint → `nest build`
  (typecheck) → `npm test` (Jest, *.spec.ts unitaires uniquement).
- **`web`** : `npm ci` → lint → `vitest run` → `next build`.
- **`tour360`** : `npm ci` → lint → `next build`. **Pas de suite de tests**
  (apps/360 n'a pas de script `test` à ce stade — vérifié).
- **`ci-ok`** : gate d'agrégation (`needs: [api, web, tour360]`, `if: always()`).
  Passe si tous les jobs déclenchés réussissent ou sont skipped ; échoue si l'un
  est `failure`/`cancelled`. → **un seul check requis** en branch protection.

### `deploy.yml` — sur push `main` (+ `workflow_dispatch`)
- **`deploy-web`** / **`deploy-360`** → Vercel ; **`deploy-api`** → Railway.
- Chaque job vérifie d'abord la présence de ses secrets. **Si absents : warning +
  skip propre (succès)**, la CI n'est jamais bloquée par des secrets non encore
  configurés.

## Décisions / compromis

### e2e non lancés en CI (compromis DB)
Les tests e2e d'`apps/api` (`*.e2e-spec.ts`) tapent une **vraie base Supabase
distante** (pas de Postgres éphémère en CI). Ils ne sont **pas** exécutés en CI :
seuls les tests unitaires (`*.spec.ts`, Prisma mocké) tournent, avec un
`DATABASE_URL` factice et `JWT_SECRET=ci-test-secret`. Alternative écartée :
provisionner un Postgres de service — reporté (le schéma multi-schemas Supabase +
migrations rendrait le job lourd). Les e2e restent lançables en local
(`npm run test:e2e`).

### Lint bloquant (dette résorbée)
Historique : les 3 apps avaient une dette lint préexistante ; les steps `lint`
étaient temporairement `continue-on-error: true`. **Cette dette a été entièrement
résorbée** (voir `docs/features/lint-debt-cleanup.md`) : les `continue-on-error`
ont été retirés, le lint est désormais une **barrière dure** au même titre que le
build et les tests, sur les 3 apps.

### Divers
- Node 22, cache npm (basé sur le `package-lock.json` racine du workspace).
- `npm ci` requiert un lock racine à jour : vérifié synchro (inclut les deps F3
  @sentry/nestjs, nestjs-pino).
- Smell à traiter plus tard : l'action `bervProject/railway-deploy@main` est
  épinglée sur une branche, pas un SHA (supply-chain).

## Secrets GitHub à configurer (par Jonathan)
Repository → Settings → Secrets and variables → Actions.

| Secret | Usage | Bloquant si absent ? |
|--------|-------|----------------------|
| `VERCEL_TOKEN` | Déploiement web + 360 | Non (skip) |
| `VERCEL_ORG_ID` | Déploiement web + 360 | Non (skip) |
| `VERCEL_PROJECT_ID_WEB` | Déploiement apps/web | Non (skip) |
| `VERCEL_PROJECT_ID_360` | Déploiement apps/360 | Non (skip) |
| `RAILWAY_TOKEN` | Déploiement apps/api | Non (skip) |
| *(var)* `RAILWAY_SERVICE` | Nom du service Railway (défaut `api`) | Non |

La CI (`ci.yml`) **ne requiert aucun secret** : elle tourne avec des placeholders.
Les vraies variables d'env applicatives sont injectées côté Vercel/Railway
(voir `docs/features/f4-env-vars-prod.md`).

## Comment tester
- Validation YAML locale : OK (parseurs). `actionlint` recommandé si dispo.
- La CI se déclenche à la première PR vers `dev`/`staging`/`main`.
- Vérifier que le check `ci-ok` apparaît et qu'il est mis en *required* dans les
  règles de protection de branche.

## Limitations connues / suite
- e2e non couverts en CI (cf. compromis). Piste : service Postgres + seed dédié.
- Lint à repasser bloquant après nettoyage (backlog #22 + api/360).
- Épingler `railway-deploy` sur un SHA.
