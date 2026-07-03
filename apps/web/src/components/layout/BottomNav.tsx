'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Search, Map, TrendingUp, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app.store';

const TABS = [
  { href: '/',        icon: Home,        label: 'Accueil'   },
  { href: '/search',  icon: Search,      label: 'Recherche' },
  { href: '/search?view=map', icon: Map, label: 'Carte'     },
  { href: '/pe',      icon: TrendingUp,  label: 'Investir'  },
] as const;

const HIDDEN_PATHS: string[] = [];

export function BottomNav() {
  const pathname = usePathname();
  const { user } = useAppStore();

  if (HIDDEN_PATHS.some(p => pathname.startsWith(p))) return null;

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href.split('?')[0]);
  };

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-[var(--color-border-default)]"
      style={{
        background: 'var(--color-bg-elevated)',
        backdropFilter: 'blur(20px) saturate(1.4)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      <div className="flex items-stretch">
        {TABS.map(({ href, icon: Icon, label }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-medium transition-colors',
              isActive(href)
                ? 'text-[var(--color-accent-primary)]'
                : 'text-[var(--color-text-tertiary)]'
            )}
          >
            <div className="relative">
              <Icon className="w-5 h-5" />
              {isActive(href) && (
                <span
                  className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full"
                  style={{ background: 'var(--color-accent-primary)' }}
                />
              )}
            </div>
            <span>{label}</span>
          </Link>
        ))}

        {/* Profile tab */}
        <Link
          href={user ? '/pe' : '#'}
          className={cn(
            'flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-medium transition-colors',
            pathname === '/profile'
              ? 'text-[var(--color-accent-primary)]'
              : 'text-[var(--color-text-tertiary)]'
          )}
        >
          <div className="relative">
            {user ? (
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center text-white"
                style={{
                  background: 'linear-gradient(135deg, var(--color-accent-primary), var(--color-gold))',
                  fontSize: 8,
                  fontWeight: 700,
                }}
              >
                {(user.fullName ?? user.email ?? '?')[0].toUpperCase()}
              </div>
            ) : (
              <User className="w-5 h-5" />
            )}
          </div>
          <span>Profil</span>
        </Link>
      </div>
    </nav>
  );
}
