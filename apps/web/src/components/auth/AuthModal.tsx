'use client';

import { useState } from 'react';
import { X, Eye, EyeOff, Loader2 } from 'lucide-react';
import { authApi } from '@/lib/api';
import { useAppStore } from '@/store/app.store';
import { Btn } from '@/components/ui';
import { cn } from '@/lib/utils';

interface AuthModalProps {
  onClose: () => void;
  defaultTab?: 'login' | 'register';
}

export function AuthModal({ onClose, defaultTab = 'login' }: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { setUser, hydrateFavorites } = useAppStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (tab === 'login') {
        const res = await authApi.login(email, password);
        const user = res.user as { id: string; email: string; fullName?: string; role: string };
        setUser({ id: user.id, email: user.email, fullName: user.fullName, role: user.role });
      } else {
        await authApi.register(email, password, fullName);
        const res = await authApi.login(email, password);
        const user = res.user as { id: string; email: string; fullName?: string; role: string };
        setUser({ id: user.id, email: user.email, fullName: user.fullName, role: user.role });
      }
      await hydrateFavorites();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[500] flex items-center justify-center p-4"
      style={{ background: 'rgba(13,15,26,0.7)', backdropFilter: 'blur(8px)' }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
        style={{ background: 'var(--color-bg-elevated)', border: '1px solid var(--color-border-default)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div>
            <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-text-primary)' }}>
              {tab === 'login' ? 'Connexion' : 'Créer un compte'}
            </h2>
            <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
              {tab === 'login' ? 'Accédez à votre espace ImmoVision' : 'Rejoignez la communauté ImmoVision'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--color-surface-subtle)] transition-colors"
            style={{ color: 'var(--color-text-tertiary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex mx-6 mb-5 rounded-lg overflow-hidden" style={{ background: 'var(--color-bg-secondary)', padding: '4px', gap: '4px' }}>
          {(['login', 'register'] as const).map((t) => (
            <button
              key={t}
              onClick={() => { setTab(t); setError(''); }}
              className={cn(
                'flex-1 py-2 rounded-md text-sm font-medium transition-all duration-200',
                tab === t
                  ? 'shadow-sm text-[var(--color-text-primary)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              )}
              style={tab === t ? { background: 'var(--color-bg-elevated)' } : {}}
            >
              {t === 'login' ? 'Se connecter' : 'S\'inscrire'}
            </button>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-6 pb-6 space-y-4">
          {tab === 'register' && (
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--color-text-primary)' }}>
                Nom complet
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required={tab === 'register'}
                placeholder="Jean Dupont"
                className="w-full px-4 py-2.5 rounded-lg text-sm outline-none transition-all"
                style={{
                  background: 'var(--color-bg-secondary)',
                  border: '1.5px solid var(--color-border-default)',
                  color: 'var(--color-text-primary)',
                  fontFamily: 'var(--font-sans)',
                }}
                onFocus={(e) => (e.target.style.borderColor = 'var(--color-accent-primary)')}
                onBlur={(e) => (e.target.style.borderColor = 'var(--color-border-default)')}
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--color-text-primary)' }}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="vous@exemple.fr"
              className="w-full px-4 py-2.5 rounded-lg text-sm outline-none transition-all"
              style={{
                background: 'var(--color-bg-secondary)',
                border: '1.5px solid var(--color-border-default)',
                color: 'var(--color-text-primary)',
                fontFamily: 'var(--font-sans)',
              }}
              onFocus={(e) => (e.target.style.borderColor = 'var(--color-accent-primary)')}
              onBlur={(e) => (e.target.style.borderColor = 'var(--color-border-default)')}
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--color-text-primary)' }}>
              Mot de passe
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full px-4 py-2.5 pr-10 rounded-lg text-sm outline-none transition-all"
                style={{
                  background: 'var(--color-bg-secondary)',
                  border: '1.5px solid var(--color-border-default)',
                  color: 'var(--color-text-primary)',
                  fontFamily: 'var(--font-sans)',
                }}
                onFocus={(e) => (e.target.style.borderColor = 'var(--color-accent-primary)')}
                onBlur={(e) => (e.target.style.borderColor = 'var(--color-border-default)')}
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--color-text-tertiary)' }}
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-sm px-3 py-2 rounded-lg" style={{ background: 'rgba(139,31,31,0.08)', color: 'var(--color-danger)' }}>
              {error}
            </p>
          )}

          <Btn variant="primary" size="md" fullWidth disabled={loading}>
            {loading ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                {tab === 'login' ? 'Connexion...' : 'Inscription...'}
              </span>
            ) : (
              tab === 'login' ? 'Se connecter' : 'Créer mon compte'
            )}
          </Btn>

          {tab === 'login' && (
            <p className="text-center text-xs" style={{ color: 'var(--color-text-tertiary)' }}>
              Compte de démo :{' '}
              <button
                type="button"
                className="underline hover:text-[var(--color-accent-primary)] transition-colors"
                onClick={() => { setEmail('investor@immovision.fr'); setPassword('Investor1234!'); }}
              >
                investor@immovision.fr
              </button>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
