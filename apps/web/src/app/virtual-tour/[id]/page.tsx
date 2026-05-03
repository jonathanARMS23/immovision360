'use client';

import { useState, useEffect, use } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, Maximize2, ChevronLeft, ChevronRight,
  Home, Sofa, BedDouble, Bath, ChefHat, Trees
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { LISTINGS } from '@/lib/data';

interface PageProps {
  params: Promise<{ id: string }>;
}

const ROOMS = [
  { id: 'salon', icon: Sofa, label: 'Salon' },
  { id: 'chambre', icon: BedDouble, label: 'Chambre' },
  { id: 'cuisine', icon: ChefHat, label: 'Cuisine' },
  { id: 'sdb', icon: Bath, label: 'Salle de bain' },
  { id: 'jardin', icon: Trees, label: 'Jardin / Terrasse' },
  { id: 'entree', icon: Home, label: 'Entrée' },
];

const HOTSPOTS = [
  { x: 30, y: 40, label: 'Vue dégagée' },
  { x: 65, y: 55, label: 'Parquet d\'époque' },
  { x: 80, y: 30, label: 'Moulures' },
];

export default function VirtualTourPage({ params }: PageProps) {
  const { id } = use(params);
  const listing = LISTINGS.find((l) => l.id === id) ?? LISTINGS[0];

  const [loading, setLoading] = useState(true);
  const [currentRoom, setCurrentRoom] = useState('salon');
  const [activeHotspot, setActiveHotspot] = useState<number | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 2200);
    return () => clearTimeout(t);
  }, []);

  // Auto-rotate simulation
  useEffect(() => {
    if (loading) return;
    const id = setInterval(() => setRotation((r) => (r + 0.2) % 360), 50);
    return () => clearInterval(id);
  }, [loading]);

  const bgImage = listing.images?.[1] ?? listing.images?.[0] ??
    'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1920&q=90';

  return (
    <div
      className={cn(
        'relative overflow-hidden transition-all duration-300',
        fullscreen ? 'fixed inset-0 z-50' : 'min-h-screen'
      )}
      style={{ background: '#0D0D0D' }}
    >
      {/* Loading screen */}
      {loading && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#0D0D0D]">
          <div className="mb-6 relative">
            <div className="w-20 h-20 rounded-full border-4 border-[var(--color-accent-primary)]/20 flex items-center justify-center">
              <div className="w-16 h-16 rounded-full border-4 border-t-[var(--color-accent-primary)] border-[var(--color-accent-primary)]/10 animate-spin" />
            </div>
            <div className="absolute inset-0 flex items-center justify-center">
              <Home className="w-6 h-6 text-[var(--color-accent-primary)]" />
            </div>
          </div>
          <p className="text-white font-semibold text-lg mb-2">Visite virtuelle en cours</p>
          <p className="text-white/50 text-sm">Chargement de l'environnement 360°...</p>
          <div className="mt-6 w-48 h-1 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[var(--color-accent-primary)] rounded-full"
              style={{
                animation: 'progressLoad 2s ease-out forwards',
              }}
            />
          </div>
          <style>{`
            @keyframes progressLoad {
              from { width: 0%; }
              to { width: 100%; }
            }
          `}</style>
        </div>
      )}

      {/* Main view */}
      <div className="relative w-full h-screen">
        {/* 360° background simulation */}
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url(${bgImage})`,
            transform: `scale(1.1) translateX(${Math.sin(rotation * Math.PI / 180) * 3}%)`,
            transition: 'transform 0.1s linear',
            opacity: loading ? 0 : 1,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/60" />

        {/* Hotspots */}
        {!loading && HOTSPOTS.map((h, i) => (
          <button
            key={i}
            className="absolute group cursor-pointer"
            style={{ left: `${h.x}%`, top: `${h.y}%` }}
            onClick={() => setActiveHotspot(activeHotspot === i ? null : i)}
          >
            <div className="relative">
              <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur-sm border-2 border-white flex items-center justify-center hover:scale-110 transition-transform">
                <div className="w-2.5 h-2.5 rounded-full bg-white" />
              </div>
              {/* Pulse ring */}
              <div className="absolute inset-0 rounded-full border-2 border-white/40 animate-ping" style={{ animationDuration: '2s' }} />
              {/* Tooltip */}
              {activeHotspot === i && (
                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-3 py-1.5 bg-white rounded-lg shadow-lg whitespace-nowrap animate-drop-in">
                  <p className="text-xs font-semibold text-[var(--color-text-primary)]">{h.label}</p>
                </div>
              )}
            </div>
          </button>
        ))}

        {/* Top bar */}
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between p-4">
          <Link
            href={`/listings/${listing.id}`}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-black/50 backdrop-blur-sm text-white text-sm hover:bg-black/70 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à l'annonce
          </Link>

          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 rounded-lg bg-black/50 backdrop-blur-sm">
              <p className="text-white text-sm font-medium">{listing.title}</p>
            </div>
            <button
              onClick={() => setFullscreen((v) => !v)}
              className="w-9 h-9 rounded-lg bg-black/50 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/70 transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation arrows */}
        <button className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/60 transition-colors">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <button className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/60 transition-colors">
          <ChevronRight className="w-6 h-6" />
        </button>

        {/* Room selector */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/60 backdrop-blur-md border border-white/10">
            {ROOMS.map(({ id: roomId, icon: Icon, label }) => (
              <button
                key={roomId}
                onClick={() => setCurrentRoom(roomId)}
                className={cn(
                  'flex flex-col items-center gap-1 px-3 py-2 rounded-lg transition-all cursor-pointer',
                  currentRoom === roomId
                    ? 'bg-white text-[var(--color-text-primary)]'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                )}
              >
                <Icon className="w-4 h-4" />
                <span className="text-xs font-medium whitespace-nowrap">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 360° indicator */}
        {!loading && (
          <div className="absolute bottom-24 right-6 w-16 h-16 rounded-full bg-black/50 backdrop-blur-sm border border-white/20 flex items-center justify-center">
            <div className="w-10 h-10 rounded-full border-2 border-white/30 flex items-center justify-center">
              <div
                className="w-2 h-6 bg-white/80 rounded-full origin-bottom"
                style={{ transform: `rotate(${rotation}deg)`, transition: 'transform 0.1s linear' }}
              />
            </div>
            <span className="absolute bottom-1 text-[8px] text-white/60 font-medium">360°</span>
          </div>
        )}
      </div>
    </div>
  );
}
