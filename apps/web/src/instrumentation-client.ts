/**
 * Sentry — instrumentation client (navigateur) pour apps/web (F3).
 *
 * Chargé automatiquement par Next (App Router). Dégradation propre : sans
 * `NEXT_PUBLIC_SENTRY_DSN`, `Sentry.init` n'est pas appelé (no-op). Aucun secret
 * en dur — le DSN Sentry est public par nature mais reste injecté via l'env.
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
