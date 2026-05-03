import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { HeroSection } from '@/components/home/HeroSection';
import { StatsBar } from '@/components/home/StatsBar';
import { FeaturedListings } from '@/components/home/FeaturedListings';
import { MapSection } from '@/components/home/MapSection';
import { PETeaser } from '@/components/home/PETeaser';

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
