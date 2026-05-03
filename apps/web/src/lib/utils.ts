import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPrice(price: number, type: 'SALE' | 'RENT' = 'SALE'): string {
  if (type === 'RENT') return `${price.toLocaleString('fr-FR')} €/mois`;
  if (price >= 1_000_000) return `${(price / 1_000_000).toFixed(2).replace('.', ',')} M€`;
  return `${Math.round(price / 1000)} k€`;
}

export function formatPriceM2(price: number): string {
  return `${price.toLocaleString('fr-FR')} €/m²`;
}

export function formatSurface(surface: number): string {
  return `${surface} m²`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString('fr-FR');
}

export const DPE_COLORS: Record<string, string> = {
  A: '#1A6B4A',
  B: '#4A9B6A',
  C: '#92C25A',
  D: '#E8D44D',
  E: '#F0A030',
  F: '#E07020',
  G: '#D04020',
};

export function scoreColor(score: number): string {
  if (score >= 9) return '#1A6B4A';
  if (score >= 8) return '#4A9B6A';
  if (score >= 7) return '#92C25A';
  if (score >= 6) return '#E8D44D';
  return '#F0A030';
}
