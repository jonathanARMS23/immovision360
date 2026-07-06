/**
 * Sentry — configuration serveur (Node runtime) pour apps/web (F3).
 *
 * Dégradation propre : sans `NEXT_PUBLIC_SENTRY_DSN`, `Sentry.init` n'est pas
 * appelé → aucune capture, aucun envoi réseau, aucun crash. Aucun secret en dur.
 */
import * as Sentry from '@sentry/nextjs';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE
      ? Number(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE)
      : 0.1,
  });
}
