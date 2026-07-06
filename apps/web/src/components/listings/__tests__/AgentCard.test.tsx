import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AgentCard, initials, formatResponseTime } from '../AgentCard';
import type { AgentInfo } from '@/types';

/**
 * Behaviour spec — card agent enrichie (Epic B8).
 * Couvre : badge vérifié conditionnel, note masquée si non notée, ventes
 * masquées si 0, délai masqué si inconnu, fallback sans agent, et les helpers
 * `initials` / `formatResponseTime`.
 */

const fullAgent: AgentInfo = {
  name: 'Sophie Martin',
  agencyName: 'Prestige Immobilier Paris',
  isVerified: true,
  rating: 4.9,
  reviewCount: 87,
  salesCount: 63,
  avgResponseMinutes: 45,
};

describe('AgentCard', () => {
  afterEach(() => cleanup());

  it('affiche le nom, l\'agence et le badge vérifié', () => {
    render(<AgentCard agent={fullAgent} />);
    expect(screen.getByText('Sophie Martin')).toBeInTheDocument();
    expect(screen.getByText('Prestige Immobilier Paris')).toBeInTheDocument();
    expect(screen.getByTestId('agent-verified-badge')).toBeInTheDocument();
  });

  it('affiche note, ventes et délai de réponse quand présents', () => {
    render(<AgentCard agent={fullAgent} />);
    expect(screen.getByTestId('agent-rating')).toHaveTextContent('4,9');
    expect(screen.getByTestId('agent-rating')).toHaveTextContent('87 avis');
    expect(screen.getByTestId('agent-sales')).toHaveTextContent('63');
    expect(screen.getByTestId('agent-response-time')).toHaveTextContent('~45 min');
  });

  it('masque le badge vérifié si l\'agent n\'est pas vérifié', () => {
    render(<AgentCard agent={{ ...fullAgent, isVerified: false }} />);
    expect(screen.queryByTestId('agent-verified-badge')).toBeNull();
  });

  it('masque l\'étoile/note quand rating est absent (pas de fausse donnée)', () => {
    render(<AgentCard agent={{ ...fullAgent, rating: undefined }} />);
    expect(screen.queryByTestId('agent-rating')).toBeNull();
    // les autres stats restent affichées
    expect(screen.getByTestId('agent-sales')).toBeInTheDocument();
  });

  it('masque les ventes quand salesCount vaut 0', () => {
    render(<AgentCard agent={{ ...fullAgent, salesCount: 0 }} />);
    expect(screen.queryByTestId('agent-sales')).toBeNull();
  });

  it('masque le délai de réponse quand inconnu', () => {
    render(<AgentCard agent={{ ...fullAgent, avgResponseMinutes: undefined }} />);
    expect(screen.queryByTestId('agent-response-time')).toBeNull();
  });

  it('rend un fallback générique sans agent (aucune stat)', () => {
    render(<AgentCard agent={undefined} />);
    expect(screen.getByText('Agent ImmoVision')).toBeInTheDocument();
    expect(screen.getByText('Agent certifié ImmoVision')).toBeInTheDocument();
    expect(screen.queryByTestId('agent-rating')).toBeNull();
    expect(screen.queryByTestId('agent-sales')).toBeNull();
    expect(screen.queryByTestId('agent-response-time')).toBeNull();
  });

  it('helper initials()', () => {
    expect(initials('Sophie Martin')).toBe('SM');
    expect(initials('Thomas')).toBe('T');
    expect(initials('  ')).toBe('?');
  });

  it('helper formatResponseTime()', () => {
    expect(formatResponseTime(45)).toBe('~45 min');
    expect(formatResponseTime(120)).toBe('~2 h');
    expect(formatResponseTime(60 * 24 * 2)).toBe('~2 j');
  });
});
