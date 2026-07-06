/**
 * Next.js instrumentation (F3 — monitoring).
 *
 * `register()` charge la config Sentry selon le runtime (Node ou Edge).
 * `onRequestError` remonte les erreurs serveur (App Router) à Sentry.
 * Sans `NEXT_PUBLIC_SENTRY_DSN`, les `Sentry.init` de ces configs sont des no-ops.
 */
import * as Sentry from '@sentry/nextjs';

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config');
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config');
  }
}

export const onRequestError = Sentry.captureRequestError;
