'use client';

import { useEffect } from 'react';
import { authApi } from '@/lib/api';
import { useAppStore } from '@/store/app.store';

interface AuthUser {
  id: string;
  email: string;
  fullName?: string;
  role: string;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setUser, logout, hydrateFavorites } = useAppStore();

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('iv_token') : null;
    if (!token) return;

    authApi
      .me()
      .then((data: unknown) => {
        const user = data as AuthUser;
        setUser({ id: user.id, email: user.email, fullName: user.fullName, role: user.role });
        void hydrateFavorites();
      })
      .catch(() => {
        logout();
      });
  }, [setUser, logout, hydrateFavorites]);

  return <>{children}</>;
}
