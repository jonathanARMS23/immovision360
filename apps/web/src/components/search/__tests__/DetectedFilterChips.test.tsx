import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { DetectedFilterChips } from '../DetectedFilterChips';
import type { ParsedSearchQuery } from '@/types';

/**
 * Behaviour spec — DetectedFilterChips (Epic B2 frontend).
 * Badge « Recherche IA activée », chips des filtres détectés, retrait individuel.
 */

const parsed: ParsedSearchQuery = {
  city: 'Bordeaux',
  rooms: 3,
  priceMax: 500000,
  features: ['terrace'],
  freeText: '',
  source: 'heuristic',
};

describe('DetectedFilterChips', () => {
  afterEach(() => cleanup());

  it('ne rend rien si parsed est null', () => {
    const { container } = render(<DetectedFilterChips parsed={null} onRemove={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('affiche le badge Recherche IA activée', () => {
    render(<DetectedFilterChips parsed={parsed} onRemove={vi.fn()} />);
    expect(screen.getByTestId('ai-search-badge')).toHaveTextContent('Recherche IA activée');
  });

  it('affiche un chip par filtre détecté', () => {
    render(<DetectedFilterChips parsed={parsed} onRemove={vi.fn()} />);
    expect(screen.getByTestId('chip-city')).toHaveTextContent('Bordeaux');
    expect(screen.getByTestId('chip-rooms')).toHaveTextContent('3 pièces');
    expect(screen.getByTestId('chip-priceMax')).toHaveTextContent('≤ 500 000 €');
    expect(screen.getByTestId('chip-feature-terrace')).toHaveTextContent('Terrasse');
  });

  it('appelle onRemove avec la bonne clé au clic sur la croix', () => {
    const onRemove = vi.fn();
    render(<DetectedFilterChips parsed={parsed} onRemove={onRemove} />);
    fireEvent.click(screen.getByLabelText('Retirer le filtre Bordeaux'));
    expect(onRemove).toHaveBeenCalledWith('city', undefined);
  });

  it('passe la value pour un équipement', () => {
    const onRemove = vi.fn();
    render(<DetectedFilterChips parsed={parsed} onRemove={onRemove} />);
    fireEvent.click(screen.getByLabelText('Retirer le filtre Terrasse'));
    expect(onRemove).toHaveBeenCalledWith('feature', 'terrace');
  });

  it('affiche le badge seul quand aucun filtre structuré (texte libre)', () => {
    render(
      <DetectedFilterChips
        parsed={{ features: [], freeText: 'penthouse', source: 'heuristic' }}
        onRemove={vi.fn()}
      />
    );
    expect(screen.getByTestId('ai-search-badge')).toBeInTheDocument();
    expect(screen.queryByTestId('chip-city')).toBeNull();
  });
});
