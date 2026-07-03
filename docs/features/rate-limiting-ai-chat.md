# Rate limiting sur POST /ai/chat et endpoints publics — 2026-07-03

## Contexte
Feature A4 d'`IMPLEMENTATION_STRATEGY.md`, choisie comme **pilote** pour valider la boucle ADA (`ada run feature` + protocole `run.js next/start/done`) avant de l'enchaîner sur le reste de l'Epic A. `POST /ai/chat` (Ollama) n'avait aucune protection contre l'abus ; les endpoints publics (`GET /listings`, `GET /search`) non plus.

## Ce qui a changé
- **Nouveau** `apps/api/src/common/guards/user-throttler.guard.ts` — `ThrottlerGuard` custom : tracker par `user:<sub>` (JWT `Authorization: Bearer`) si présent et valide, sinon fallback `ip:<ip>`.
- `apps/api/src/app.module.ts` — `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }])` (garde-fou global 60 req/min/IP) + `APP_GUARD` → `UserThrottlerGuard`.
- `apps/api/src/ai/ai.controller.ts` — `@Throttle({ default: { limit: 10, ttl: 60_000 } })` sur `POST /ai/chat` (10 req/min/utilisateur).
- **Nouveau** `apps/api/test/throttling.e2e-spec.ts` — specs e2e (11 tests).
- `apps/api/package.json`, `package.json` (racine) — `@nestjs/throttler`, et fix annexe `class-validator`/`class-transformer` manquants à la racine du monorepo (bloquait le chargement de toute la suite e2e, indépendamment du rate limiting).

Aucun changement de schéma Prisma (confirmé en phase "schema" — le throttling est géré en mémoire, pas de table dédiée).

## Décisions techniques
- **Tracker custom plutôt que le tracker par défaut d'`@nestjs/throttler`** : nécessaire car `POST /ai/chat` n'a pas de `JwtAuthGuard`, donc pas de garantie qu'un `user` soit présent sur la requête — le tracker doit gérer les deux cas (authentifié → par utilisateur, anonyme → par IP) sans crasher.
- **60 req/min/IP en garde-fou global** plutôt que rien par défaut sur les endpoints publics — volontairement large pour ne pas gêner l'usage humain normal, resserrable plus tard si abus constaté.

## Comment tester
```bash
cd apps/api && npx jest --config ./test/jest-e2e.json throttling
```
Résultat attendu : `Tests: 11 passed, 11 total`.

## Écarts avec les specs / limitations connues
Revue de code finale : **APPROUVÉ AVEC RÉSERVES** (non bloquant pour merge en dev/staging, mais à traiter avant la mise en prod) :
1. `trust proxy` non configuré dans `apps/api/src/main.ts` — en prod derrière un reverse proxy (Vercel/Railway), soit le rate limit devient inopérant (tout le trafic anonyme partage l'IP du proxy), soit il devient contournable via `X-Forwarded-For` si `trust proxy` est mal configuré. **À trancher selon l'infra de déploiement retenue.**
2. `GET /` (health check) n'est pas exempté du throttling global — un load balancer qui sonde `/` à haute fréquence depuis une IP fixe risque de se prendre des 429. Ajouter `@SkipThrottle()` sur `app.controller.ts`.
3. Dette pré-existante remontée (pas introduite par cette feature) : fallback `'fallback-secret'` en dur si `JWT_SECRET` n'est pas défini, propagé par le nouveau guard — à corriger dans un ticket dédié (throw au boot si absent).

**Bug annexe détecté (non corrigé, hors scope) :** `apps/api/src/search/search.service.ts:39` référence un champ Prisma `promoteur` inexistant sur `Deal` (le vrai champ est `promoterId`) — `GET /search` renvoie 500 en continu. Ajouté à `ROADMAP.md` comme bug critique séparé.

## Suite
- Corriger les 3 réserves de la revue avant toute mise en prod.
- Traiter le bug `promoteur`/`promoterId` (hotfix indépendant).
- Poursuivre l'Epic A (`IMPLEMENTATION_STRATEGY.md`) maintenant que le pilote a validé la boucle ADA de bout en bout (tracking `run.js` fiable malgré l'avertissement `ada status` sur les hooks non câblés — ce dernier concerne un autre sous-système, pas le state-machine `run.js`).
