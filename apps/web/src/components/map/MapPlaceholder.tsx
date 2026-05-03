'use client';

import { useState } from 'react';
import { formatPrice } from '@/lib/utils';
import type { Listing } from '@/types';

interface MapPlaceholderProps {
  listings?: Listing[];
  className?: string;
  height?: string;
}

export function MapPlaceholder({
  listings = [],
  className = '',
  height = '100%',
}: MapPlaceholderProps) {
  const [hovered, setHovered] = useState<string | null>(null);

  // Normalize listing coords to SVG viewport (0-600, 0-400)
  const SVG_W = 600;
  const SVG_H = 400;

  const lats = listings.map((l) => l.lat);
  const lngs = listings.map((l) => l.lng);
  const minLat = Math.min(...lats, 43.3) - 0.3;
  const maxLat = Math.max(...lats, 49.0) + 0.3;
  const minLng = Math.min(...lngs, -1.0) - 0.5;
  const maxLng = Math.max(...lngs, 7.5) + 0.5;

  const toSvg = (lat: number, lng: number) => ({
    x: ((lng - minLng) / (maxLng - minLng)) * SVG_W,
    y: SVG_H - ((lat - minLat) / (maxLat - minLat)) * SVG_H,
  });

  return (
    <div
      className={`relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border-default)] ${className}`}
      style={{ height, background: '#E8E4D8' }}
    >
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="w-full h-full"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* Background */}
        <rect width={SVG_W} height={SVG_H} fill="#E8E4D8" />

        {/* Grid of streets */}
        {Array.from({ length: 12 }).map((_, i) => (
          <line
            key={`h${i}`}
            x1={0}
            y1={(i + 1) * (SVG_H / 13)}
            x2={SVG_W}
            y2={(i + 1) * (SVG_H / 13)}
            stroke="#D4CFC4"
            strokeWidth={1}
          />
        ))}
        {Array.from({ length: 16 }).map((_, i) => (
          <line
            key={`v${i}`}
            x1={(i + 1) * (SVG_W / 17)}
            y1={0}
            x2={(i + 1) * (SVG_W / 17)}
            y2={SVG_H}
            stroke="#D4CFC4"
            strokeWidth={1}
          />
        ))}

        {/* Major roads */}
        <path d={`M 0 ${SVG_H * 0.35} Q ${SVG_W * 0.5} ${SVG_H * 0.3} ${SVG_W} ${SVG_H * 0.4}`} stroke="#C8C2B0" strokeWidth={3} fill="none" />
        <path d={`M ${SVG_W * 0.3} 0 L ${SVG_W * 0.32} ${SVG_H}`} stroke="#C8C2B0" strokeWidth={2.5} fill="none" />
        <path d={`M ${SVG_W * 0.65} 0 Q ${SVG_W * 0.68} ${SVG_H * 0.5} ${SVG_W * 0.7} ${SVG_H}`} stroke="#C8C2B0" strokeWidth={2} fill="none" />

        {/* River */}
        <path
          d={`M 0 ${SVG_H * 0.6} C ${SVG_W * 0.2} ${SVG_H * 0.58} ${SVG_W * 0.4} ${SVG_H * 0.64} ${SVG_W * 0.6} ${SVG_H * 0.61} S ${SVG_W * 0.85} ${SVG_H * 0.56} ${SVG_W} ${SVG_H * 0.59}`}
          stroke="#9BB8D4"
          strokeWidth={10}
          fill="none"
          opacity={0.5}
        />

        {/* Building blocks */}
        {[
          { x: 40, y: 30, w: 60, h: 50 },
          { x: 120, y: 20, w: 80, h: 60 },
          { x: 240, y: 40, w: 50, h: 40 },
          { x: 380, y: 25, w: 70, h: 55 },
          { x: 460, y: 15, w: 90, h: 45 },
          { x: 60, y: 140, w: 55, h: 45 },
          { x: 160, y: 130, w: 65, h: 55 },
          { x: 290, y: 145, w: 75, h: 40 },
          { x: 420, y: 135, w: 60, h: 50 },
          { x: 50, y: 280, w: 70, h: 45 },
          { x: 150, y: 290, w: 55, h: 50 },
          { x: 340, y: 280, w: 80, h: 45 },
          { x: 460, y: 285, w: 65, h: 55 },
        ].map((b, i) => (
          <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={2} fill="#D0C8B8" opacity={0.6} />
        ))}

        {/* Green spaces */}
        <ellipse cx={540} cy={180} rx={50} ry={35} fill="#B8CCA8" opacity={0.4} />
        <ellipse cx={200} cy={320} rx={40} ry={28} fill="#B8CCA8" opacity={0.4} />

        {/* Listing markers */}
        {listings.map((listing) => {
          const { x, y } = toSvg(listing.lat, listing.lng);
          const isHovered = hovered === listing.id;
          const label = formatPrice(
            listing.price,
            listing.type === 'Location' ? 'RENT' : 'SALE'
          );

          return (
            <g key={listing.id} onMouseEnter={() => setHovered(listing.id)} onMouseLeave={() => setHovered(null)}>
              {/* Halo */}
              {isHovered && (
                <circle cx={x} cy={y} r={22} fill="rgba(44,43,94,0.15)" />
              )}
              {/* Pin */}
              <circle
                cx={x}
                cy={y}
                r={isHovered ? 16 : 12}
                fill={isHovered ? '#2C2B5E' : 'white'}
                stroke="#2C2B5E"
                strokeWidth={2}
                style={{ transition: 'all 0.2s' }}
                className="cursor-pointer"
              />
              {/* Label */}
              <text
                x={x}
                y={y + 4}
                textAnchor="middle"
                fontSize={isHovered ? 8 : 7}
                fontWeight="600"
                fill={isHovered ? 'white' : '#2C2B5E'}
                style={{ fontFamily: 'Inter, sans-serif', transition: 'all 0.2s', pointerEvents: 'none', userSelect: 'none' }}
              >
                {label.split(' ')[0]}
              </text>

              {/* Tooltip on hover */}
              {isHovered && (
                <g>
                  <rect
                    x={x - 60}
                    y={y - 52}
                    width={120}
                    height={36}
                    rx={6}
                    fill="white"
                    filter="drop-shadow(0 2px 6px rgba(0,0,0,0.15))"
                  />
                  <text
                    x={x}
                    y={y - 38}
                    textAnchor="middle"
                    fontSize={8}
                    fontWeight="700"
                    fill="#0D0D0D"
                    style={{ fontFamily: 'Inter, sans-serif', pointerEvents: 'none', userSelect: 'none' }}
                  >
                    {listing.city}
                  </text>
                  <text
                    x={x}
                    y={y - 25}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight="800"
                    fill="#2C2B5E"
                    style={{ fontFamily: 'Inter, sans-serif', pointerEvents: 'none', userSelect: 'none' }}
                  >
                    {label}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Map attribution */}
      <div className="absolute bottom-2 right-2 text-[10px] text-[var(--color-text-tertiary)] bg-white/70 rounded px-1.5 py-0.5">
        ImmoVision Map
      </div>
    </div>
  );
}
