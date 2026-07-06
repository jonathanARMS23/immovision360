import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EmptyState } from '../EmptyState';

describe('EmptyState', () => {
  it('renders the title and description', () => {
    render(
      <EmptyState
        title="Aucun favori pour l’instant"
        description="Cliquez sur le cœur d’une annonce pour la sauvegarder."
      />
    );

    expect(screen.getByRole('heading', { name: 'Aucun favori pour l’instant' })).toBeInTheDocument();
    expect(
      screen.getByText('Cliquez sur le cœur d’une annonce pour la sauvegarder.')
    ).toBeInTheDocument();
  });

  it('always renders an inline SVG illustration (never text-only)', () => {
    render(<EmptyState title="Vide" />);
    expect(screen.getByTestId('empty-state-illustration').tagName.toLowerCase()).toBe('svg');
  });

  it('renders the CTA and fires its onClick callback', async () => {
    const onClick = vi.fn();
    render(
      <EmptyState
        title="Aucun deal"
        action={{ label: 'Actualiser', onClick }}
      />
    );

    const button = screen.getByRole('button', { name: 'Actualiser' });
    expect(button).toBeInTheDocument();

    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders the CTA as a link when an href is provided', () => {
    render(
      <EmptyState
        title="Aucun bien"
        action={{ label: 'Découvrir les biens', href: '/search' }}
      />
    );

    const link = screen.getByRole('link', { name: 'Découvrir les biens' });
    expect(link).toHaveAttribute('href', '/search');
  });

  it('renders a secondary action alongside the primary one', () => {
    render(
      <EmptyState
        title="Aucun résultat"
        action={{ label: 'Réinitialiser', onClick: () => {} }}
        secondaryAction={{ label: 'Retour', href: '/' }}
      />
    );

    expect(screen.getByRole('button', { name: 'Réinitialiser' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour' })).toHaveAttribute('href', '/');
  });

  it('renders no action controls when none are provided', () => {
    render(<EmptyState title="Vide" description="Rien à afficher" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
