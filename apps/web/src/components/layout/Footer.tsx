import Link from 'next/link';
import { Building2, Share2, Link2, ExternalLink } from 'lucide-react';

const LINKS = {
  Produit: [
    { label: 'Rechercher', href: '/search' },
    { label: 'Estimer un bien', href: '/search?type=estimer' },
    { label: 'Investir en PE', href: '/pe' },
    { label: 'Visite virtuelle', href: '#' },
  ],
  Société: [
    { label: 'À propos', href: '#' },
    { label: 'Carrières', href: '#' },
    { label: 'Blog', href: '#' },
    { label: 'Presse', href: '#' },
  ],
  Legal: [
    { label: 'CGU', href: '#' },
    { label: 'Politique de confidentialité', href: '#' },
    { label: 'Cookies', href: '#' },
    { label: 'Mentions légales', href: '#' },
  ],
};

export function Footer() {
  return (
    <footer
      className="border-t border-[var(--color-border-default)]"
      style={{ background: 'var(--color-bg-secondary)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-12">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-[var(--color-accent-primary)] flex items-center justify-center">
                <Building2 className="w-5 h-5 text-white" />
              </div>
              <span
                className="text-xl font-bold text-[var(--color-text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Immo<span style={{ color: 'var(--color-gold)' }}>Vision</span>
              </span>
            </div>
            <p className="text-sm text-[var(--color-text-secondary)] mb-4 leading-relaxed">
              La plateforme immobilière premium qui associe expertise humaine et intelligence artificielle.
            </p>
            <div className="flex items-center gap-3">
              {[Share2, Link2, ExternalLink].map((Icon, i) => (
                <a
                  key={i}
                  href="#"
                  className="w-8 h-8 rounded-lg border border-[var(--color-border-default)] flex items-center justify-center text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] transition-colors"
                >
                  <Icon className="w-4 h-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Links */}
          {Object.entries(LINKS).map(([category, links]) => (
            <div key={category}>
              <h4 className="text-sm font-semibold text-[var(--color-text-primary)] mb-4">
                {category}
              </h4>
              <ul className="space-y-2">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border-t border-[var(--color-border-default)] pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-[var(--color-text-tertiary)]">
            © {new Date().getFullYear()} ImmoVision SAS. Tous droits réservés.
          </p>
          <p className="text-xs text-[var(--color-text-tertiary)]">
            Propulsé par l’IA · Fait avec soin en France
          </p>
        </div>
      </div>
    </footer>
  );
}
