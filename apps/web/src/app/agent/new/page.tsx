'use client';

import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { ListingWizard } from '@/components/agent/ListingWizard';
import { useAgentGuard } from '@/hooks/useAgentGuard';

export default function NewListingPage() {
  const guard = useAgentGuard('/');

  if (guard !== 'authorized') {
    return (
      <>
        <Navbar />
        <div
          className="pt-16 flex items-center justify-center"
          style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}
        >
          <p className="text-sm text-[var(--color-text-tertiary)]">
            {guard === 'checking' ? 'Vérification de votre accès…' : 'Redirection…'}
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="pt-16" style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <ListingWizard />
        </div>
      </div>
      <Footer />
    </>
  );
}
