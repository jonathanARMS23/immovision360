import Link from 'next/link';
import { ArrowRight, TrendingUp, Shield, Users } from 'lucide-react';
import { DealCard } from '@/components/deals/DealCard';
import { Btn } from '@/components/ui';
import { DEALS } from '@/lib/data';
import type { Deal } from '@/types';

async function fetchDeals(): Promise<Deal[]> {
  try {
    const res = await fetch(
      `${process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/deals`,
      { cache: 'no-store' }
    );
    if (!res.ok) throw new Error('fetch failed');
    const raw = (await res.json()) as Record<string, unknown>[];
    return raw.map((d) => {
      const raisedAmount = (d.raisedAmount as number) ?? (d.raised as number) ?? 0;
      const targetAmount = (d.targetAmount as number) ?? (d.total as number) ?? 0;
      return {
        ...d,
        ticket: (d.minTicket as number) ?? (d.ticket as number) ?? 0,
        raised: targetAmount > 0 ? Math.round((raisedAmount / targetAmount) * 100) : 0,
        total: targetAmount,
        raisedAmount,
        targetAmount,
      };
    }) as Deal[];
  } catch {
    return DEALS;
  }
}

export async function PETeaser() {
  const deals = await fetchDeals();

  return (
    <section className="py-16 px-4" style={{ background: 'var(--color-bg-inverse)' }}>
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between mb-10 gap-6">
          <div>
            <p className="text-xs font-semibold tracking-widest uppercase mb-2" style={{ color: 'var(--color-gold)' }}>
              Private Equity Immobilier
            </p>
            <h2
              className="text-3xl font-bold mb-3"
              style={{ fontFamily: 'var(--font-display)', color: 'var(--color-text-inverse)' }}
            >
              Investissez comme
              <br />
              les institutionnels
            </h2>
            <p className="text-sm max-w-md" style={{ color: 'rgba(250,250,248,0.6)' }}>
              Accédez à des projets immobiliers institutionnels à partir de 10 000€.
              IRR moyen de notre portefeuille : 12,4%.
            </p>
          </div>

          {/* Key advantages */}
          <div className="grid grid-cols-3 gap-4 flex-shrink-0">
            {[
              { icon: TrendingUp, label: 'IRR cible', value: '12-15%' },
              { icon: Shield, label: 'Sécurisé', value: 'SPV dédié' },
              { icon: Users, label: 'Investisseurs', value: '1 200+' },
            ].map(({ icon: Icon, label, value }, i) => (
              <div key={i} className="text-center">
                <div className="w-10 h-10 rounded-lg mx-auto mb-2 flex items-center justify-center" style={{ background: 'rgba(160,120,64,0.2)' }}>
                  <Icon className="w-5 h-5" style={{ color: 'var(--color-gold)' }} />
                </div>
                <p className="text-xs" style={{ color: 'rgba(250,250,248,0.5)' }}>{label}</p>
                <p className="text-sm font-semibold" style={{ color: 'var(--color-text-inverse)' }}>{value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Deals grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {deals.map((deal) => (
            <DealCard key={deal.id} deal={deal} />
          ))}
        </div>

        {/* CTA */}
        <div className="text-center">
          <Link href="/pe">
            <Btn variant="gold" size="lg" icon={<ArrowRight className="w-4 h-4" />}>
              Accéder au dashboard PE
            </Btn>
          </Link>
        </div>
      </div>
    </section>
  );
}
