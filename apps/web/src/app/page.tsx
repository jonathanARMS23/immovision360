import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { HeroSection } from '@/components/home/HeroSection';
import { StatsBar } from '@/components/home/StatsBar';
import { FeaturedListings } from '@/components/home/FeaturedListings';
import { MapSection } from '@/components/home/MapSection';
import { PETeaser } from '@/components/home/PETeaser';

// Force le rendu dynamique : la home fetch les vraies annonces/deals depuis l'API
// au runtime. Sans ça, le build Docker (API injoignable) pré-rendait statiquement
// la page avec les données mock, servies indéfiniment (l'ISR ne se déclenche pas
// en self-hosted standalone). Voir docs/features/home-dynamic-rendering.md.
export const dynamic = 'force-dynamic';

export default function HomePage() {
  return (
    <>
      <Navbar />
      <main>
        <HeroSection />
        <StatsBar />
        <FeaturedListings />
        <MapSection />
        <PETeaser />
      </main>
      <Footer />
    </>
  );
}
