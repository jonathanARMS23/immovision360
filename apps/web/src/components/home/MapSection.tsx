'use client';

import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { MapPlaceholder } from '@/components/map/MapPlaceholder';
import { Btn } from '@/components/ui';
import { LISTINGS } from '@/lib/data';

export function MapSection() {
  return (
    <section className="py-16 px-4" style={{ background: 'var(--color-bg-secondary)' }}>
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          {/* Text */}
          <div>
            <p className="text-xs font-semibold tracking-widest uppercase text-[var(--color-gold)] mb-3">
              Vue cartographique
            </p>
            <h2
              className="text-3xl font-bold text-[var(--color-text-primary)] mb-4"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Explorez les biens
              <br />
              sur la carte
            </h2>
            <p className="text-[var(--color-text-secondary)] mb-6 leading-relaxed">
              Visualisez l’ensemble des annonces sur une carte interactive. Filtrez par prix,
              surface, type de bien. Découvrez les quartiers à fort potentiel identifiés par notre IA.
            </p>

            <div className="space-y-3 mb-8">
              {[
                { icon: MapPin, text: '48 000 biens géolocalisés en temps réel' },
                { icon: MapPin, text: 'Zones de chaleur par niveau de demande' },
                { icon: MapPin, text: 'POI : écoles, transports, commerces' },
              ].map(({ icon: Icon, text }, i) => (
                <div key={i} className="flex items-start gap-3">
                  <div className="w-5 h-5 rounded-full bg-[var(--color-accent-primary)]/10 flex items-center justify-center mt-0.5">
                    <Icon className="w-3 h-3 text-[var(--color-accent-primary)]" />
                  </div>
                  <p className="text-sm text-[var(--color-text-secondary)]">{text}</p>
                </div>
              ))}
            </div>

            <Link href="/search?view=map">
              <Btn variant="primary" size="lg" icon={<ArrowRight className="w-4 h-4" />}>
                Ouvrir la carte
              </Btn>
            </Link>
          </div>

          {/* Map */}
          <div className="h-80 lg:h-[420px]">
            <MapPlaceholder listings={LISTINGS} height="100%" />
          </div>
        </div>
      </div>
    </section>
  );
}
