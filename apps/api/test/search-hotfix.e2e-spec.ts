import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

/**
 * Specs TDD — Hotfix validation: /search endpoint
 * -----------------------------------------------
 * Regression test suite pour le hotfix sur la clause "promoteur" invalide
 * retirée du where.OR du SearchService.
 *
 * Objectif :
 *  - Confirmer que GET /search?q=<terme> retourne 200 (pas 500)
 *  - Valider que la recherche fonctionne avec des termes multiples
 *  - Vérifier la structure de réponse (listings + deals)
 */

describe('Search Hotfix (e2e) — GET /search regression', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /search — clause promoteur supprimée', () => {
    it('retourne 200 pour une recherche simple sans paramètres invalides', async () => {
      const res = await request(app.getHttpServer()).get('/search?q=paris');

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('listings');
      expect(res.body).toHaveProperty('deals');
      expect(Array.isArray(res.body.listings)).toBe(true);
      expect(Array.isArray(res.body.deals)).toBe(true);
    });

    it('retourne 200 avec une recherche multi-termes', async () => {
      const res = await request(app.getHttpServer()).get(
        '/search?q=appartement%20paris%2016',
      );

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('listings');
      expect(res.body).toHaveProperty('deals');
    });

    it('retourne 200 avec une recherche par code postal', async () => {
      const res = await request(app.getHttpServer()).get('/search?q=75016');

      expect(res.status).toBe(200);
    });

    it('retourne un objet vide (listings et deals vides) si la recherche ne retourne rien', async () => {
      const res = await request(app.getHttpServer()).get(
        '/search?q=zxcvbnmqwertyuiopasdfghjkl',
      );

      expect(res.status).toBe(200);
      expect(res.body.listings).toEqual([]);
      expect(res.body.deals).toEqual([]);
    });

    it('retourne une réponse structurée avec query et total', async () => {
      const res = await request(app.getHttpServer()).get('/search?q=test');

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('query');
      expect(res.body).toHaveProperty('total');
      expect(typeof res.body.total).toBe('number');
    });

    it('ne retourne jamais 500 (Internal Server Error) sur des recherches valides', async () => {
      const terms = ['paris', 'lyon'];

      for (const term of terms) {
        const res = await request(app.getHttpServer()).get(
          `/search?q=${encodeURIComponent(term)}`,
        );
        expect(res.status).not.toBe(500);
        expect(res.status).toBe(200);
      }
    });
  });

  describe('GET /search — gestion des paramètres invalides', () => {
    it('retourne une liste vide si q est vide', async () => {
      const res = await request(app.getHttpServer()).get('/search?q=');

      expect(res.status).toBe(200);
      expect(res.body.listings).toEqual([]);
      expect(res.body.deals).toEqual([]);
    });

    it('retourne une liste vide si q contient seulement des espaces', async () => {
      const res = await request(app.getHttpServer()).get(
        '/search?q=%20%20%20',
      );

      expect(res.status).toBe(200);
      expect(res.body.listings).toEqual([]);
      expect(res.body.deals).toEqual([]);
    });

    it('retourne une liste vide si aucun q fourni (400 ou 200 avec réponse vide)', async () => {
      const res = await request(app.getHttpServer()).get('/search');

      // Le comportement peut être 400 (param requis) ou 200 avec réponse vide selon l'implémentation
      expect([200, 400]).toContain(res.status);
    });
  });
});
