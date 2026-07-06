'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { use } from 'react';
import {
  ChevronLeft, ChevronRight, Heart, Share2, Camera,
  BedDouble, Square, Layers, Compass, Car, Box, CalendarDays,
  ChevronDown, ChevronUp, School, Train, ShoppingBag, Zap, Video,
  Rotate3d, MapPin, Bot,
} from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { ListingCard } from '@/components/listings/ListingCard';
import { PhotoLightbox } from '@/components/listings/PhotoLightbox';
import { InlineOfferForm } from '@/components/listings/InlineOfferForm';
import { AgentCard } from '@/components/listings/AgentCard';
import { FairValueWidget } from '@/components/listings/FairValueWidget';
import { AIMarketAnalysis } from '@/components/listings/AIMarketAnalysis';
import { Badge, Btn } from '@/components/ui';
import { cn, formatPrice, formatPriceM2, DPE_COLORS, scoreColor } from '@/lib/utils';
import { useAppStore } from '@/store/app.store';
import { listingsApi } from '@/lib/api';
import { LISTINGS } from '@/lib/data';
import type { Listing } from '@/types';

interface PageProps {
  params: Promise<{ id: string }>;
}

const POI_DATA = {
  Écoles: [
    { name: 'École primaire Jean Moulin', distance: '180 m', rating: 4.5, type: 'école' },
    { name: 'Collège Victor Hugo', distance: '420 m', rating: 4.2, type: 'collège' },
    { name: 'Lycée Henri IV', distance: '780 m', rating: 4.8, type: 'lycée' },
    { name: 'Crèche Les Petits Lutins', distance: '240 m', rating: 4.6, type: 'crèche' },
  ],
  Transports: [
    { name: 'Métro - Ligne 9', distance: '120 m', type: 'métro' },
    { name: 'Bus 32, 52, 70', distance: '80 m', type: 'bus' },
    { name: 'Vélib\'', distance: '60 m', type: 'vélo' },
    { name: 'Gare Saint-Lazare', distance: '2,1 km', type: 'gare' },
  ],
  Commerces: [
    { name: 'Monoprix', distance: '200 m', rating: 4.1, type: 'supermarché' },
    { name: 'Marché couvert', distance: '350 m', rating: 4.7, type: 'marché' },
    { name: 'Pharmacie du Parc', distance: '150 m', rating: 4.4, type: 'pharmacie' },
    { name: 'Restaurant gastronomique', distance: '90 m', rating: 4.9, type: 'restaurant' },
  ],
};

type POICategory = keyof typeof POI_DATA;

function DetailSkeleton() {
  return (
    <>
      <Navbar />
      <div className="pt-16 animate-pulse" style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}>
        <div className="bg-[var(--color-border-default)]" style={{ height: '72vh', maxHeight: '640px' }} />
        <div className="max-w-7xl mx-auto px-4 py-8">
          <div className="flex flex-col lg:flex-row gap-8">
            <div className="flex-1 space-y-4">
              <div className="h-8 bg-[var(--color-border-default)] rounded w-2/3" />
              <div className="h-4 bg-[var(--color-border-default)] rounded w-1/3" />
              <div className="grid grid-cols-4 gap-3">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-16 bg-[var(--color-border-default)] rounded" />
                ))}
              </div>
            </div>
            <div className="lg:w-80 xl:w-96">
              <div className="h-64 bg-[var(--color-border-default)] rounded-[var(--radius-xl)]" />
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

export default function ListingDetailPage({ params }: PageProps) {
  const { id } = use(params);
  const [listing, setListing] = useState<Listing | null>(null);
  const [similar, setSimilar] = useState<Listing[]>([]);
  const [loadingListing, setLoadingListing] = useState(true);

  useEffect(() => {
    listingsApi
      .getById(id)
      .then((data) => {
        setListing(data);
        listingsApi
          .getSimilar(data.id)
          .then((data2) => setSimilar(data2))
          // Ne jamais montrer de fausses annonces si l'API échoue : masquer
          // la section plutôt que d'inventer des biens (la section est déjà
          // conditionnée par similar.length > 0 plus bas dans la page).
          .catch(() => setSimilar([]));
      })
      .catch(() => {
        if (process.env.NODE_ENV !== 'production') {
          // Confort dev uniquement (API locale pas encore démarrée) : ne
          // jamais faire ça en prod, ce serait présenter une annonce
          // fictive comme réelle.
          const fallback = LISTINGS.find((l) => l.id === id) ?? LISTINGS[0];
          setListing(fallback);
          setSimilar(LISTINGS.filter((l) => l.id !== fallback.id).slice(0, 3));
          return;
        }
        notFound();
      })
      .finally(() => setLoadingListing(false));
  }, [id]);

  const [photoIdx, setPhotoIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [poiTab, setPoiTab] = useState<POICategory>('Écoles');
  const { toggleFavorite, isFavorite } = useAppStore();

  if (loadingListing) return <DetailSkeleton />;
  if (!listing) return <DetailSkeleton />;

  const fav = isFavorite(listing.id);

  const images = listing.images ?? ['https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200&q=80'];

  const features = [
    { icon: Square, label: 'Surface', value: `${listing.surface} m²` },
    { icon: Layers, label: 'Pièces', value: `${listing.rooms} pièces` },
    { icon: BedDouble, label: 'Chambres', value: `${listing.beds} chambres` },
    { icon: Layers, label: 'Étage', value: listing.floor !== undefined ? (listing.floor === 0 ? 'RDC' : `${listing.floor}e étage`) : 'N/A' },
    { icon: Compass, label: 'Exposition', value: listing.exposition ?? 'N/A' },
    { icon: Car, label: 'Parking', value: listing.parking ? 'Inclus' : 'Non' },
    { icon: Box, label: 'Cave', value: listing.cave ? 'Incluse' : 'Non' },
    { icon: CalendarDays, label: 'Année', value: listing.year?.toString() ?? 'N/A' },
  ];

  return (
    <>
      <Navbar />
      <div className="pt-16" style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}>
        {/* Hero Gallery */}
        <div className="relative" style={{ height: '72vh', maxHeight: '640px' }}>
          {/* Main image */}
          <div
            className="absolute inset-0 bg-cover bg-center transition-all duration-500"
            style={{ backgroundImage: `url(${images[photoIdx]})` }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />

          {/* Virtual Tour Hero CTA — first photo only */}
          {photoIdx === 0 && (
            <div
              className="absolute inset-0 flex items-center justify-center z-10 transition-opacity duration-300"
              style={{ background: 'linear-gradient(135deg, rgba(44,43,94,0.88) 0%, rgba(123,121,212,0.75) 100%)' }}
            >
              <div className="text-center max-w-sm px-6">
                {/* Badge */}
                <div
                  className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full mb-5"
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    backdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255,255,255,0.25)',
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#C4964E] animate-pulse" />
                  <span className="text-white text-xs font-bold tracking-[0.15em] uppercase">Visite Virtuelle 3D</span>
                </div>

                {/* Animated icon */}
                <div className="flex items-center justify-center mb-5">
                  <div className="relative w-20 h-20">
                    <div
                      className="absolute inset-0 rounded-full animate-ping"
                      style={{ background: 'rgba(123,121,212,0.35)' }}
                    />
                    <div
                      className="absolute inset-2 rounded-full animate-ping"
                      style={{ background: 'rgba(123,121,212,0.2)', animationDelay: '0.5s' }}
                    />
                    <div
                      className="absolute inset-0 flex items-center justify-center rounded-full"
                      style={{ background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)', border: '2px solid rgba(255,255,255,0.3)' }}
                    >
                      <Rotate3d className="w-9 h-9 text-white" />
                    </div>
                  </div>
                </div>

                {/* Title */}
                <h3
                  className="text-white text-xl font-bold mb-2 leading-tight"
                  style={{ fontFamily: 'var(--font-display)', textShadow: '0 1px 8px rgba(0,0,0,0.4)' }}
                >
                  Explorez chaque pièce
                  <br />
                  <span style={{ color: '#C4964E' }}>en immersif</span>
                </h3>

                {/* Stats row */}
                <div className="flex items-center justify-center gap-4 mb-6 mt-3">
                  <div className="flex items-center gap-1.5 text-white/75 text-xs">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>6 pièces visitables</span>
                  </div>
                  <span className="w-px h-3 bg-white/30" />
                  <div className="flex items-center gap-1.5 text-white/75 text-xs">
                    <Bot className="w-3.5 h-3.5" />
                    <span>Guide IA actif</span>
                  </div>
                  <span className="w-px h-3 bg-white/30" />
                  <div className="flex items-center gap-1.5 text-white/75 text-xs">
                    <Rotate3d className="w-3.5 h-3.5" />
                    <span>360°</span>
                  </div>
                </div>

                {/* CTA */}
                <a
                  href={`${process.env.NEXT_PUBLIC_TOUR360_URL ?? 'http://localhost:3002'}/tour/${listing.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <button
                    className="px-8 py-3 rounded-full text-sm font-bold transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer shadow-lg"
                    style={{ background: 'white', color: 'var(--color-accent-primary)' }}
                  >
                    Commencer la visite →
                  </button>
                </a>

                {/* Skip — only if more than one photo */}
                {images.length > 1 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setPhotoIdx(1); }}
                    className="block mx-auto mt-3 text-white/45 text-xs hover:text-white/70 transition-colors cursor-pointer"
                  >
                    Voir les photos
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Controls */}
          {images.length > 1 && (
            <>
              <button
                onClick={() => setPhotoIdx((i) => (i - 1 + images.length) % images.length)}
                className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
              >
                <ChevronLeft className="w-5 h-5 text-[var(--color-text-primary)]" />
              </button>
              <button
                onClick={() => setPhotoIdx((i) => (i + 1) % images.length)}
                className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
              >
                <ChevronRight className="w-5 h-5 text-[var(--color-text-primary)]" />
              </button>
            </>
          )}

          {/* Top bar */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-20">
            <Link
              href="/search"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/80 backdrop-blur-sm text-sm font-medium text-[var(--color-text-primary)] hover:bg-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Retour
            </Link>
            <div className="flex items-center gap-2">
              <button
                className="w-9 h-9 rounded-lg bg-white/80 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
                aria-label="Partager"
              >
                <Share2 className="w-4 h-4 text-[var(--color-text-primary)]" />
              </button>
              <button
                onClick={() => toggleFavorite(listing.id)}
                className="w-9 h-9 rounded-lg bg-white/80 backdrop-blur-sm flex items-center justify-center hover:bg-white transition-colors"
                aria-label="Favoris"
              >
                <Heart
                  className="w-4 h-4"
                  fill={fav ? '#8B1F1F' : 'none'}
                  stroke={fav ? '#8B1F1F' : 'currentColor'}
                />
              </button>
            </div>
          </div>

          {/* Bottom: thumbnails + photo count */}
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between z-20">
            <div className="flex gap-2">
              {images.slice(0, 5).map((img, i) => (
                <button
                  key={i}
                  onClick={() => { setPhotoIdx(i); setLightboxOpen(true); }}
                  aria-label={`Ouvrir la photo ${i + 1} en plein écran`}
                  className={cn(
                    'w-12 h-12 rounded-lg bg-cover bg-center border-2 transition-all cursor-pointer',
                    i === photoIdx
                      ? 'border-white scale-105'
                      : 'border-white/40 opacity-70 hover:opacity-100'
                  )}
                  style={{ backgroundImage: `url(${img})` }}
                />
              ))}
            </div>
            <button
              onClick={() => setLightboxOpen(true)}
              aria-label="Voir toutes les photos en plein écran"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/50 backdrop-blur-sm text-white text-sm hover:bg-black/70 transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              {photoIdx + 1}/{images.length}
            </button>
          </div>
        </div>

        {/* Full-screen photo lightbox (ROADMAP #6 / Epic B1) */}
        <PhotoLightbox
          images={images}
          index={photoIdx}
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          onIndexChange={setPhotoIdx}
        />

        {/* Main content */}
        <div className="max-w-7xl mx-auto px-4 py-8">
          <div className="flex flex-col lg:flex-row gap-8">
            {/* Left column (70%) */}
            <div className="flex-1 min-w-0">
              {/* Header */}
              <div className="mb-6">
                <div className="flex flex-wrap gap-2 mb-2">
                  <Badge variant={listing.type === 'Vente' ? 'accent' : 'teal'}>
                    {listing.type}
                  </Badge>
                  {listing.badge && (
                    <Badge variant={listing.badge === 'Sous offre' ? 'warning' : 'gold'}>
                      {listing.badge}
                    </Badge>
                  )}
                  <span
                    className="inline-flex items-center text-xs font-semibold px-2 py-1 rounded-full text-white"
                    style={{ background: DPE_COLORS[listing.dpe] }}
                  >
                    DPE {listing.dpe}
                  </span>
                </div>
                <h1
                  className="text-2xl lg:text-3xl font-bold text-[var(--color-text-primary)] mb-1"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {listing.title}
                </h1>
                <p className="text-[var(--color-text-secondary)]">{listing.city}</p>
              </div>

              {/* Features grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
                {features.map(({ icon: Icon, label, value }) => (
                  <div
                    key={label}
                    className="p-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)]"
                    style={{ background: 'var(--color-bg-elevated)' }}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <Icon className="w-3.5 h-3.5 text-[var(--color-text-tertiary)]" />
                      <span className="text-xs text-[var(--color-text-tertiary)]">{label}</span>
                    </div>
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">{value}</p>
                  </div>
                ))}
              </div>

              {/* Description */}
              <div className="mb-8">
                <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-3">
                  Description
                </h2>
                <div
                  className="text-sm text-[var(--color-text-secondary)] leading-relaxed"
                  style={{
                    maxHeight: descExpanded ? 'none' : '80px',
                    overflow: 'hidden',
                  }}
                >
                  {listing.description ?? 'Aucune description disponible.'}
                </div>
                <button
                  onClick={() => setDescExpanded((v) => !v)}
                  className="mt-2 flex items-center gap-1 text-sm font-medium text-[var(--color-accent-primary)] hover:text-[var(--color-accent-hover)] transition-colors cursor-pointer"
                >
                  {descExpanded ? (
                    <>Voir moins <ChevronUp className="w-4 h-4" /></>
                  ) : (
                    <>Lire la description complète <ChevronDown className="w-4 h-4" /></>
                  )}
                </button>
              </div>

              {/* Analyse de marché IA (Epic B5 frontend) */}
              <AIMarketAnalysis
                listingId={listing.id}
                transactionType={listing.type === 'Location' ? 'RENT' : 'SALE'}
              />

              {/* POI Tabs */}
              <div className="mb-8">
                <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-4">
                  Points d’intérêt
                </h2>
                <div className="flex gap-2 mb-4">
                  {(Object.keys(POI_DATA) as POICategory[]).map((tab) => {
                    const icons = { Écoles: School, Transports: Train, Commerces: ShoppingBag };
                    const Icon = icons[tab];
                    return (
                      <button
                        key={tab}
                        onClick={() => setPoiTab(tab)}
                        className={cn(
                          'flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer',
                          poiTab === tab
                            ? 'bg-[var(--color-accent-primary)] text-white'
                            : 'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-border-default)]'
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        {tab}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  {POI_DATA[poiTab].map((poi, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between p-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)]"
                      style={{ background: 'var(--color-bg-elevated)' }}
                    >
                      <div>
                        <p className="text-sm font-medium text-[var(--color-text-primary)]">{poi.name}</p>
                        <p className="text-xs text-[var(--color-text-tertiary)]">{poi.type}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-[var(--color-accent-primary)]">{poi.distance}</p>
                        {'rating' in poi && (
                          <p className="text-xs text-[var(--color-gold)]">★ {poi.rating}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right column — Sticky sidebar (30%) */}
            <div className="lg:w-80 xl:w-96 flex-shrink-0">
              <div className="sticky top-24">
                <div
                  className="rounded-[var(--radius-xl)] border border-[var(--color-border-default)] p-6 shadow-[var(--shadow-lg)]"
                  style={{ background: 'var(--color-bg-elevated)' }}
                >
                  {/* Price */}
                  <div className="mb-4">
                    <p className="text-3xl font-bold text-[var(--color-text-primary)]">
                      {formatPrice(listing.price, listing.type === 'Location' ? 'RENT' : 'SALE')}
                    </p>
                    <p className="text-sm text-[var(--color-text-tertiary)] mt-0.5">
                      {formatPriceM2(listing.priceM2)}
                    </p>
                  </div>

                  {/* AI Score */}
                  {listing.score >= 7.5 && (
                    <div className="mb-4 p-3 rounded-[var(--radius-md)]" style={{ background: 'var(--color-gold-light)' }}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5">
                          <Zap className="w-4 h-4" style={{ color: 'var(--color-gold)' }} />
                          <span className="text-sm font-semibold" style={{ color: 'var(--color-gold)' }}>
                            Score IA
                          </span>
                        </div>
                        <span className="text-lg font-bold" style={{ color: scoreColor(listing.score) }}>
                          {listing.score}/10
                        </span>
                      </div>
                      {/* Score gauge */}
                      <div className="h-2 rounded-full bg-white/50 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${listing.score * 10}%`,
                            background: scoreColor(listing.score),
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Estimation IA — widget fair value (Epic B6) */}
                  <FairValueWidget
                    listingId={listing.id}
                    transactionType={listing.type === 'Location' ? 'RENT' : 'SALE'}
                  />

                  {/* Contact */}
                  <div className="space-y-2 mb-4">
                    {/* Offre inline (Epic B7) — uniquement pour les ventes */}
                    {listing.type === 'Vente' && (
                      <InlineOfferForm
                        listingId={listing.id}
                        price={listing.price}
                        listingTitle={listing.title}
                      />
                    )}
                    <Btn variant="primary" size="lg" fullWidth>
                      Contacter l’agent
                    </Btn>
                    <a
                      href={`${process.env.NEXT_PUBLIC_TOUR360_URL ?? 'http://localhost:3002'}/tour/${listing.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Btn
                        variant="secondary"
                        size="lg"
                        fullWidth
                        icon={<Video className="w-4 h-4" />}
                      >
                        Visite virtuelle
                      </Btn>
                    </a>
                  </div>

                  {/* Agent info — card enrichie (Epic B8) */}
                  <AgentCard agent={listing.agent} />
                </div>
              </div>
            </div>
          </div>

          {/* Similar listings */}
          {similar.length > 0 && (
            <div className="mt-12 pt-8 border-t border-[var(--color-border-default)]">
              <h2
                className="text-2xl font-bold text-[var(--color-text-primary)] mb-6"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Biens similaires
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {similar.map((l) => (
                  <ListingCard key={l.id} listing={l} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}
