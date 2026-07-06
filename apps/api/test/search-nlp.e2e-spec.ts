import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

/**
 * Specs E2E — GET /search?q= (NLP → filtres structurés, B2) + GET /search/parse
 * ------------------------------------------------------------------------------
 * Endpoint public. Le parsing heuristique est déterministe : ces tests ne
 * dépendent pas d'Ollama. On vérifie que la requête libre est traduite en
 * filtres (ville/pièces/prix/équipement) et que la recherche substring
 * historique reste fonctionnelle (backward compatibility).
 *
 * Ville de test : Bordeaux (présente dans le gazetteer heuristique).
 */

jest.setTimeout(60_000);

describe('GET /search (e2e) — NLP → filtres structurés (public)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const owner = {
    email: 'search-nlp-owner@immovision.io',
    password: 'Owner123!',
    fullName: 'Search NLP Owner',
  };

  let ownerId: string;
  const ids: Record<string, string> = {};
  const createdIds: string[] = [];

  const create = (params: {
    key: string;
    title: string;
    city: string;
    rooms: number;
    price: number;
    features?: Prisma.JsonObject;
  }) =>
    prisma.listing
      .create({
        data: {
          ownerId,
          title: params.title,
          price: new Prisma.Decimal(params.price),
          surfaceM2: new Prisma.Decimal(90),
          rooms: params.rooms,
          bedrooms: Math.max(1, params.rooms - 1),
          city: params.city,
          address: '2 rue de la Recherche',
          type: 'SALE',
          status: 'ACTIVE',
          features: params.features ?? {},
        },
      })
      .then((l) => {
        ids[params.key] = l.id;
        createdIds.push(l.id);
        return l;
      });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    prisma = moduleFixture.get(PrismaService);

    const hash = await bcrypt.hash(owner.password, 12);
    const rec = await prisma.user.upsert({
      where: { email: owner.email },
      update: {},
      create: {
        email: owner.email,
        passwordHash: hash,
        fullName: owner.fullName,
      },
    });
    ownerId = rec.id;

    // A : match complet (Bordeaux, 4 pièces, 450k, terrasse)
    await create({
      key: 'match',
      title: 'Bien NLP match terrasse',
      city: 'Bordeaux',
      rooms: 4,
      price: 450_000,
      features: { terrace: true },
    });
    // B : trop peu de pièces
    await create({
      key: 'fewRooms',
      title: 'Bien NLP 2 pièces',
      city: 'Bordeaux',
      rooms: 2,
      price: 450_000,
      features: { terrace: true },
    });
    // C : trop cher
    await create({
      key: 'tooExpensive',
      title: 'Bien NLP cher',
      city: 'Bordeaux',
      rooms: 4,
      price: 900_000,
      features: { terrace: true },
    });
    // D : autre ville
    await create({
      key: 'otherCity',
      title: 'Bien NLP Lyon',
      city: 'Lyon',
      rooms: 4,
      price: 450_000,
      features: { terrace: true },
    });
    // E : sans terrasse
    await create({
      key: 'noTerrace',
      title: 'Bien NLP sans terrasse',
      city: 'Bordeaux',
      rooms: 4,
      price: 450_000,
      features: {},
    });
    // F : titre unique pour tester le fallback substring
    await create({
      key: 'unique',
      title: 'ZzUniquePenthouseMarker',
      city: 'Marseille',
      rooms: 5,
      price: 800_000,
    });
  });

  afterAll(async () => {
    await prisma.listing
      .deleteMany({ where: { id: { in: createdIds } } })
      .catch(() => undefined);
    await prisma.user.delete({ where: { id: ownerId } }).catch(() => undefined);
    await app.close();
  });

  const idsIn = (body: { listings: Array<{ id: string }> }) =>
    body.listings.map((l) => l.id);

  it('traduit "4 pièces Bordeaux terrasse < 500k" en filtres structurés', async () => {
    const res = await request(app.getHttpServer())
      .get('/search')
      .query({ q: '4 pièces Bordeaux terrasse < 500k' });

    expect(res.status).toBe(200);
    expect(res.body.filters.city).toBe('Bordeaux');
    expect(res.body.filters.rooms).toBe(4);
    expect(res.body.filters.priceMax).toBe(500_000);
    expect(res.body.filters.features).toContain('terrace');

    const found = idsIn(res.body);
    expect(found).toContain(ids.match);
    expect(found).not.toContain(ids.fewRooms); // 2 pièces
    expect(found).not.toContain(ids.tooExpensive); // 900k
    expect(found).not.toContain(ids.otherCity); // Lyon
    expect(found).not.toContain(ids.noTerrace); // pas de terrasse
  });

  it('conserve la recherche substring historique (backward compatible)', async () => {
    const res = await request(app.getHttpServer())
      .get('/search')
      .query({ q: 'ZzUniquePenthouseMarker' });

    expect(res.status).toBe(200);
    expect(res.body.filters.source).toBeDefined();
    expect(idsIn(res.body)).toContain(ids.unique);
  });

  it('GET /search/parse retourne les filtres sans exécuter la recherche', async () => {
    const res = await request(app.getHttpServer())
      .get('/search/parse')
      .query({ q: 'studio Bordeaux 75011 à partir de 300k' });

    expect(res.status).toBe(200);
    expect(res.body.city).toBe('Bordeaux');
    expect(res.body.rooms).toBe(1); // studio
    expect(res.body.priceMin).toBe(300_000);
    expect(res.body.postalCode).toBe('75011');
    expect(res.body.listings).toBeUndefined(); // parse only
  });

  it('q vide → résultat vide', async () => {
    const res = await request(app.getHttpServer())
      .get('/search')
      .query({ q: '' });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
    expect(res.body.listings).toEqual([]);
  });
});
