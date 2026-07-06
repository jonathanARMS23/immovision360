import { Test, TestingModule } from '@nestjs/testing';
import { ListingType } from '@prisma/client';
import { NlpSearchService } from './nlp-search.service';
import { AiService } from './ai.service';

/**
 * Specs unitaires B2 — parsing NLP de recherche.
 * AiService (Ollama) mocké. Par défaut Ollama est down : on vérifie que le
 * parsing heuristique déterministe suffit, et que l'enrichissement Ollama ne
 * complète que les champs manquants (jamais d'écrasement).
 */
describe('NlpSearchService', () => {
  let service: NlpSearchService;
  const aiMock = { chat: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [NlpSearchService, { provide: AiService, useValue: aiMock }],
    }).compile();
    service = moduleRef.get(NlpSearchService);
    aiMock.chat.mockRejectedValue(new Error('ARIA_UNAVAILABLE'));
  });

  describe('parsing heuristique', () => {
    it('parse une requête complète type "3 pièces Paris 75011 < 500k"', async () => {
      const res = await service.parse('3 pièces Paris 75011 < 500k');
      expect(res.city).toBe('Paris');
      expect(res.rooms).toBe(3);
      expect(res.priceMax).toBe(500_000);
      expect(res.postalCode).toBe('75011');
      expect(res.source).toBe('heuristic');
    });

    it('gère les montants groupés "500 000 €" et "1 200 000"', async () => {
      expect((await service.parse('appartement 500 000 €')).priceMax).toBe(
        500_000,
      );
      expect((await service.parse('maison 1 200 000')).priceMax).toBe(
        1_200_000,
      );
    });

    it('gère les suffixes k et m', async () => {
      expect((await service.parse('Lyon 450k')).priceMax).toBe(450_000);
      expect((await service.parse('villa 1.5m')).priceMax).toBe(1_500_000);
    });

    it('détecte priceMin via "à partir de"', async () => {
      const res = await service.parse('Bordeaux à partir de 300k');
      expect(res.priceMin).toBe(300_000);
      expect(res.priceMax).toBeUndefined();
    });

    it('mappe studio → 1 pièce et T3/F3 → 3 pièces', async () => {
      expect((await service.parse('studio Nantes')).rooms).toBe(1);
      expect((await service.parse('T3 Lille')).rooms).toBe(3);
      expect((await service.parse('F4 Nice')).rooms).toBe(4);
    });

    it('extrait la surface minimale', async () => {
      const res = await service.parse('80 m2 Paris');
      expect(res.surfaceMin).toBe(80);
      // le "80" ne doit pas être interprété comme prix
      expect(res.priceMax).toBeUndefined();
    });

    it('extrait les équipements', async () => {
      const res = await service.parse(
        'appartement avec terrasse parking et piscine',
      );
      expect(res.features).toEqual(
        expect.arrayContaining(['terrace', 'parking', 'pool']),
      );
    });

    it('détecte le type location vs vente', async () => {
      expect((await service.parse('location Paris')).type).toBe(
        ListingType.RENT,
      );
      expect((await service.parse('acheter maison Lyon')).type).toBe(
        ListingType.SALE,
      );
    });

    it('gère les villes composées (Aix-en-Provence)', async () => {
      expect((await service.parse('villa Aix-en-Provence')).city).toBe(
        'Aix-en-Provence',
      );
    });

    it('renvoie un résultat vide pour une requête vide', async () => {
      const res = await service.parse('   ');
      expect(res.features).toEqual([]);
      expect(res.city).toBeUndefined();
      expect(res.source).toBe('heuristic');
    });

    it('conserve le texte libre résiduel signifiant', async () => {
      const res = await service.parse('loft lumineux Paris');
      expect(res.city).toBe('Paris');
      expect(res.freeText).toContain('loft');
      expect(res.freeText).toContain('lumineux');
    });

    it('ne fait pas de faux positif de ville (mots contenant un nom de ville)', async () => {
      // "nicely" ne doit pas matcher "Nice"
      const res = await service.parse('appartement nicely renove');
      expect(res.city).toBeUndefined();
    });
  });

  describe('enrichissement Ollama (fallback)', () => {
    it("n'appelle pas Ollama si la ville est déjà trouvée par l'heuristique", async () => {
      await service.parse('3 pièces Paris');
      expect(aiMock.chat).not.toHaveBeenCalled();
    });

    it('appelle Ollama quand aucune ville trouvée et complète la ville', async () => {
      aiMock.chat.mockResolvedValue({
        response:
          '{"city":"Perpignan","rooms":null,"priceMax":null,"type":null,"features":[]}',
      });
      const res = await service.parse('bel appartement à Perpignan');
      expect(aiMock.chat).toHaveBeenCalledTimes(1);
      expect(res.city).toBe('Perpignan');
      expect(res.source).toBe('heuristic+ollama');
    });

    it('retombe sur heuristique si Ollama est injoignable', async () => {
      const res = await service.parse('bel appartement quelque part');
      expect(res.city).toBeUndefined();
      expect(res.source).toBe('heuristic');
    });

    it("n'écrase jamais une valeur heuristique avec Ollama", async () => {
      // rooms=2 trouvé par heuristique ; Ollama tente rooms=9 → ignoré.
      aiMock.chat.mockResolvedValue({
        response:
          '{"city":"Perpignan","rooms":9,"priceMax":null,"type":null,"features":[]}',
      });
      const res = await service.parse('2 pièces à Perpignan');
      expect(res.rooms).toBe(2);
      expect(res.city).toBe('Perpignan');
    });

    it('ignore un JSON Ollama invalide', async () => {
      aiMock.chat.mockResolvedValue({ response: 'désolé je ne sais pas' });
      const res = await service.parse('appartement introuvable-ville');
      expect(res.source).toBe('heuristic');
    });
  });
});
