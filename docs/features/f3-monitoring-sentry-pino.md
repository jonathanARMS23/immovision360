# F3 — Monitoring : Sentry + logs structurés Pino

## Contexte
Epic F3 (`IMPLEMENTATION_STRATEGY.md`) : capturer les erreurs (front + API) et
produire des logs structurés exploitables en production. L'agent initialement en
charge s'est interrompu ; cette tâche évalue l'état sur disque et complète les 3
apps. **Principe transverse : dégradation propre — sans DSN, aucune capture,
aucun envoi réseau, aucun crash.** Aucun secret en dur.

## apps/api (NestJS) — Sentry + Pino

### Sentry
- `src/instrument.ts` — importé en **tout premier** dans `main.ts` (avant
  `NestFactory`) pour l'auto-instrumentation. `Sentry.init` **conditionnel sur
  `SENTRY_DSN`** ; expose `sentryEnabled` (log de boot). `tracesSampleRate` via
  `SENTRY_TRACES_SAMPLE_RATE` (défaut 0.1).
- `app.module.ts` — `SentryModule.forRoot()` + `SentryGlobalFilter` en
  `APP_FILTER` : capture les exceptions non gérées puis délègue au comportement
  HTTP par défaut. No-op d'envoi si Sentry non initialisé.

### Logs Pino (`nestjs-pino`)
- `src/observability/logger.config.ts` — `pino-http` : chaque requête est loguée
  en JSON avec **méthode, url, statut, durée** (`responseTime`). Enrichissements :
  - `customProps` ajoute `userId` quand la requête est authentifiée (`req.user.sub`).
  - `redact` : `req.headers.authorization` + `req.headers.cookie` jamais logués.
  - dev → `pino-pretty` (lisible) ; **test → `silent`** (n'encombre pas les e2e) ;
    prod → JSON brut sur stdout. Niveau via `LOG_LEVEL`.
- `main.ts` — `app.useLogger(app.get(Logger))` : Pino devient le logger Nest.
  Aucun `console.*` restant dans `src` (vérifié).
- Correctif au passage : `void bootstrap()` (résout `no-floating-promises`).

## apps/web (Next.js 16) & apps/360 (Next.js 15) — `@sentry/nextjs`
Même configuration minimale dans les deux apps (fichiers dans `src/`) :
- `sentry.server.config.ts` / `sentry.edge.config.ts` — `Sentry.init` conditionnel
  sur `NEXT_PUBLIC_SENTRY_DSN` (runtimes Node & Edge).
- `instrumentation.ts` — `register()` charge la config selon `NEXT_RUNTIME` ;
  exporte `onRequestError = Sentry.captureRequestError` (erreurs serveur App Router).
- `instrumentation-client.ts` — `Sentry.init` client conditionnel sur DSN.

Ces hooks (`instrumentation.ts`, `instrumentation-client.ts`, `onRequestError`)
sont **chargés nativement par Next 15.3+/16** : pas besoin de `withSentryConfig`
pour la capture d'erreurs. `withSentryConfig` (wrapping de `next.config`) ne sert
qu'à l'**upload des source maps** + release, qui nécessite un `SENTRY_AUTH_TOKEN`
— volontairement **non wiré** ici (aucun projet Sentry encore créé, et éviter tout
risque sur le build Next 16). À ajouter côté prod quand les projets existent (voir
« Prérequis Jonathan »).

DSN via `NEXT_PUBLIC_SENTRY_DSN` (le DSN Sentry est public par nature) ;
`NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` optionnel (défaut 0.1). `.env.local.example`
des deux apps mis à jour.

## Prérequis manuels (Jonathan)
1. Créer les projets Sentry : 1 backend (Node) + 1–2 frontend (Next) — ou un seul
   projet partagé.
2. Poser les DSN :
   - apps/api (Railway) : `SENTRY_DSN` (+ opt. `SENTRY_TRACES_SAMPLE_RATE`, `LOG_LEVEL`).
   - apps/web & apps/360 (Vercel) : `NEXT_PUBLIC_SENTRY_DSN` (+ opt.
     `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`).
3. (Optionnel, prod) Pour l'upload des source maps front : ajouter
   `withSentryConfig(nextConfig, { org, project, authToken: SENTRY_AUTH_TOKEN })`
   dans `next.config.ts` des apps web/360 + secret `SENTRY_AUTH_TOKEN` en CI.

Sans DSN, les 3 apps tournent normalement, monitoring désactivé (no-op).

## Comment tester
```bash
# API : sans SENTRY_DSN → log de boot "Sentry: disabled (no SENTRY_DSN)", logs Pino JSON.
cd apps/api && npm run start:dev
# Avec un DSN de test : SENTRY_DSN=... npm run start:dev → "Sentry: enabled".
# Builds/tests (doivent rester verts) :
cd apps/api && npm run lint && npm run build && npm test
cd apps/web && npm run lint && npm run build && npm test
cd apps/360 && npm run lint && npm run build
```
Vérification manuelle d'une capture : avec un DSN réel, déclencher une erreur
serveur (route inexistante forcée / throw) et confirmer l'event dans Sentry.

## État / vérifs
- apps/api : lint 0, build 0, 71 unit ✓ (Pino silencieux en test, e2e OK).
- apps/web : lint 0, build 0, 167 Vitest ✓.
- apps/360 : lint 0, build 0 (pas de suite de tests).

## Limitations / suite
- `withSentryConfig` (source maps front) non wiré — étape prod optionnelle documentée.
- Pas d'alerting configuré (règles Sentry, dashboards Grafana/Prometheus) : hors
  scope F3, à définir côté produit/infra.
- `tracesSampleRate` par défaut 0.1 — à ajuster selon le volume prod.
