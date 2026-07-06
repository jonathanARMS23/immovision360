'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import { Sun, Moon, Menu, X, Building2, LogOut, User, Heart } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Btn } from '@/components/ui';
import { useAppStore } from '@/store/app.store';
import { AuthModal } from '@/components/auth/AuthModal';

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [authModal, setAuthModal] = useState<'login' | 'register' | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const { theme, setTheme } = useTheme();
  // `mounted` sans setState-in-effect : le rendu serveur renvoie false, le client
  // true après hydratation (évite le mismatch de thème). getSnapshot=true côté
  // client, getServerSnapshot=false.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const { user, logout } = useAppStore();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinks = [
    { href: '/search', label: 'Rechercher' },
    { href: '/estimate', label: 'Estimer' },
    { href: '/pe', label: 'Investir PE' },
    { href: '/search?type=agents', label: 'Agents' },
  ];

  const initials = user?.fullName
    ? user.fullName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : user?.email?.slice(0, 2).toUpperCase() ?? 'JD';

  return (
    <>
      <header
        className={cn(
          'fixed top-0 left-0 right-0 z-50 transition-all duration-500',
          scrolled ? 'glass' : 'bg-transparent'
        )}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 flex-shrink-0">
              <div
                className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center transition-colors duration-300',
                  scrolled ? 'bg-[var(--color-accent-primary)]' : 'bg-[var(--color-gold)]'
                )}
              >
                <Building2 className="w-5 h-5 text-white" />
              </div>
              <span
                className="text-xl font-bold transition-colors duration-300"
                style={{
                  fontFamily: 'var(--font-display)',
                  color: scrolled ? 'var(--color-text-primary)' : 'white',
                }}
              >
                Immo<span style={{ color: scrolled ? 'var(--color-gold)' : '#F5D78E' }}>Vision</span>
              </span>
            </Link>

            {/* Nav links (desktop) */}
            <nav className="hidden md:flex items-center gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    'px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-200',
                    scrolled
                      ? 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  )}
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            {/* Right actions */}
            <div className="hidden md:flex items-center gap-3">
              {/* Dark mode toggle */}
              {mounted && (
                <button
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  className={cn(
                    'w-9 h-9 rounded-lg flex items-center justify-center transition-colors duration-200',
                    scrolled
                      ? 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  )}
                  aria-label="Basculer le thème"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              )}

              {user ? (
                /* User menu */
                <div className="relative">
                  <button
                    onClick={() => setUserMenuOpen((v) => !v)}
                    className="flex items-center gap-2 rounded-full transition-all hover:opacity-90"
                  >
                    <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold"
                      style={{ background: 'linear-gradient(135deg, var(--color-accent-primary), var(--color-gold))' }}>
                      {initials}
                    </div>
                  </button>
                  {userMenuOpen && (
                    <div
                      className="absolute right-0 top-12 w-52 rounded-xl shadow-xl overflow-hidden"
                      style={{ background: 'var(--color-bg-elevated)', border: '1px solid var(--color-border-default)' }}
                    >
                      <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--color-border-default)' }}>
                        <p className="text-sm font-semibold truncate" style={{ color: 'var(--color-text-primary)' }}>
                          {user.fullName ?? user.email}
                        </p>
                        <p className="text-xs truncate" style={{ color: 'var(--color-text-tertiary)' }}>{user.email}</p>
                      </div>
                      <div className="py-1">
                        <Link href="/favorites" className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-[var(--color-surface-subtle)] transition-colors"
                          style={{ color: 'var(--color-text-secondary)' }}
                          onClick={() => setUserMenuOpen(false)}>
                          <Heart className="w-4 h-4" />
                          Mes favoris
                        </Link>
                        <Link href="/pe" className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-[var(--color-surface-subtle)] transition-colors"
                          style={{ color: 'var(--color-text-secondary)' }}
                          onClick={() => setUserMenuOpen(false)}>
                          <User className="w-4 h-4" />
                          Mon espace PE
                        </Link>
                        <button
                          onClick={() => { logout(); setUserMenuOpen(false); }}
                          className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-[var(--color-surface-subtle)] transition-colors"
                          style={{ color: 'var(--color-danger)' }}
                        >
                          <LogOut className="w-4 h-4" />
                          Se déconnecter
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Auth buttons */
                <>
                  <Btn
                    variant={scrolled ? 'secondary' : 'ghost'}
                    size="sm"
                    style={!scrolled ? { color: 'white', borderColor: 'rgba(255,255,255,0.3)' } : {}}
                    onClick={() => setAuthModal('login')}
                  >
                    Se connecter
                  </Btn>
                  <Btn
                    variant={scrolled ? 'primary' : 'gold'}
                    size="sm"
                    onClick={() => setAuthModal('register')}
                  >
                    S&apos;inscrire
                  </Btn>
                </>
              )}
            </div>

            {/* Mobile menu toggle */}
            <button
              className={cn(
                'md:hidden w-9 h-9 rounded-lg flex items-center justify-center transition-colors',
                scrolled ? 'text-[var(--color-text-primary)]' : 'text-white'
              )}
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Menu"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="md:hidden glass border-t border-[var(--color-border-default)] animate-drop-in">
            <nav className="max-w-7xl mx-auto px-4 py-3 flex flex-col gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="px-4 py-3 rounded-lg text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] transition-colors"
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </Link>
              ))}
              <div className="pt-2 pb-1 flex items-center gap-3">
                {user ? (
                  <Btn variant="secondary" size="sm" fullWidth onClick={() => { logout(); setMenuOpen(false); }}>
                    Se déconnecter
                  </Btn>
                ) : (
                  <Btn variant="primary" size="sm" fullWidth onClick={() => { setAuthModal('login'); setMenuOpen(false); }}>
                    Se connecter
                  </Btn>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      {authModal && (
        <AuthModal
          defaultTab={authModal}
          onClose={() => setAuthModal(null)}
        />
      )}
    </>
  );
}
