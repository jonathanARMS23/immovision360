/**
 * Sentry instrumentation (F3 — monitoring).
 *
 * DOIT être importé en tout premier dans `main.ts` (avant NestFactory et tout
 * autre module) pour que l'auto-instrumentation OpenTelemetry de Sentry patche
 * les librairies au chargement.
 *
 * Dégradation propre : si `SENTRY_DSN` n'est pas défini (aucun projet Sentry
 * créé côté Jonathan pour l'instant), `Sentry.init` n'est pas appelé et toutes
 * les API Sentry deviennent des no-ops — aucun crash, aucun envoi réseau.
 */
import * as Sentry from '@sentry/nestjs';

const dsn = process.env.SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    // Échantillonnage des traces de performance : configurable, prudent par défaut.
    tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE
      ? Number(process.env.SENTRY_TRACES_SAMPLE_RATE)
      : 0.1,
  });
}

/** Vrai si Sentry a bien été initialisé (DSN présent). Pour les logs de boot. */
export const sentryEnabled = Boolean(dsn);
