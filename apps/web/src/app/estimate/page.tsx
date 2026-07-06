'use client';

import { Sparkles } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { EstimateForm } from '@/components/estimate/EstimateForm';

/**
 * Page publique d'estimation (Epic E1 — lead-gen style Zestimate, sans compte).
 * Consomme `POST /ai/estimate` + `POST /ai/estimate/lead` via `estimateApi`.
 */
export default function EstimatePage() {
  return (
    <>
      <Navbar />
      <main className="pt-16" style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}>
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <header className="text-center mb-8">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold mb-4"
              style={{ background: 'var(--color-gold-light)', color: 'var(--color-gold)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Estimation IA gratuite
            </span>
            <h1
              className="text-3xl sm:text-4xl font-bold text-[var(--color-text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Combien vaut votre bien&nbsp;?
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)] mt-3 max-w-lg mx-auto">
              Obtenez une fourchette de prix indicative en quelques secondes, basée sur les biens
              comparables du marché. Sans engagement, sans création de compte.
            </p>
          </header>

          <EstimateForm />
        </div>
      </main>
      <Footer />
    </>
  );
}
