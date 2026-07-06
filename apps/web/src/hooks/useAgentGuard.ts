'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/store/app.store';

export type GuardState = 'checking' | 'authorized' | 'denied';

// AGENT workspace roles. ADMIN is a superset and the backend agent endpoints
// accept both (@Roles(AGENT, ADMIN)).
const ALLOWED_ROLES = ['AGENT', 'ADMIN'];

/**
 * Client-side role gate for the agent workspace pages (`/agent`, `/agent/new`).
 * Waits for the store `user` (hydrated by AuthProvider via /auth/me) before
 * deciding, so an authenticated agent is never bounced mid-hydration. No token
 * → redirect immediately. Non-agent → redirect. The real authorization is
 * enforced server-side; this only drives UX.
 */
export function useAgentGuard(redirectTo = '/'): GuardState {
  const router = useRouter();
  const { user } = useAppStore();

  const token =
    typeof window !== 'undefined' ? localStorage.getItem('iv_token') : null;

  // État dérivé (pas de setState dans un effet) :
  // - pas de token → refusé
  // - token mais user pas encore hydraté → en cours de vérification
  // - rôle autorisé → autorisé, sinon refusé
  const guard: GuardState = !token
    ? 'denied'
    : !user
      ? 'checking'
      : ALLOWED_ROLES.includes(user.role)
        ? 'authorized'
        : 'denied';

  // Seul effet de bord : la redirection (jamais de setState ici).
  useEffect(() => {
    if (guard === 'denied') router.replace(redirectTo);
  }, [guard, router, redirectTo]);

  return guard;
}
