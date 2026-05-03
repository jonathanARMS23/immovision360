'use client';

import { useEffect, useRef, useState } from 'react';

const STATS = [
  { value: '48 000', label: 'Annonces actives', suffix: '' },
  { value: '1 200', label: 'Agents partenaires', suffix: '' },
  { value: '32', label: 'Pays couverts', suffix: '' },
  { value: '4,9', label: 'Note utilisateurs', suffix: '/5' },
];

export function StatsBar() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setVisible(true); },
      { threshold: 0.3 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={ref}
      className="py-12"
      style={{ background: 'var(--color-bg-inverse)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {STATS.map((stat, i) => (
            <div
              key={i}
              className="text-center"
              style={{
                opacity: visible ? 1 : 0,
                transform: visible ? 'translateY(0)' : 'translateY(20px)',
                transition: `opacity 0.6s ${i * 0.1}s ease, transform 0.6s ${i * 0.1}s ease`,
              }}
            >
              <p
                className="text-4xl font-bold mb-1"
                style={{
                  fontFamily: 'var(--font-display)',
                  color: 'var(--color-gold)',
                }}
              >
                {stat.value}
                <span className="text-2xl">{stat.suffix}</span>
              </p>
              <p className="text-sm" style={{ color: 'rgba(250,250,248,0.6)' }}>
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
