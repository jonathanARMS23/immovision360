import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma, UserRole } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { StorageService } from './../src/storage/storage.service';

/**
 * Specs E2E — Backend agent (C1).
 * - GET /agent/listings : biens de l'agent connecté (RBAC AGENT, isolation).
 * - POST /listings/photos : upload multipart vers le bucket public `listings`.
 * - POST /listings : création avec ownerId dérivé du JWT (pas du body).
 * StorageService est mocké (aucun réseau).
 */
jest.setTimeout(30_000);

describe('Backend agent (e2e) — C1', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const storageMock = {
    upload: jest.fn(async (params: { path: string }) => ({
      path: params.path,
    })),
    createSignedUrl: jest.fn(async () => 'https://signed.example/x'),
    getPublicUrl: jest.fn(
      (_bucket: string, path: string) => `https://pub.example/${path}`,
    ),
    remove: jest.fn(async () => undefined),
  };

  const createUser = async (params: { email: string; role: UserRole }) => {
    const passwordHash = await bcrypt.hash('Password123!', 12);
    const user = await prisma.user.upsert({
      where: { email: params.email },
      update: { role: params.role },
      create: {
        email: params.email,
        passwordHash,
        fullName: params.email,
        role: params.role,
      },
    });
    const token = jwt.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    return { id: user.id, token };
  };

  let agentA: { id: string; token: string };
  let agentB: { id: string; token: string };
  let buyer: { id: string; token: string };

  const createdListingIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(StorageService)
      .useValue(storageMock)
      .compile();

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
    jwt = moduleFixture.get(JwtService);

    agentA = await createUser({
      email: 'c1-agent-a@immovision.io',
      role: UserRole.AGENT,
    });
    agentB = await createUser({
      email: 'c1-agent-b@immovision.io',
      role: UserRole.AGENT,
    });
    buyer = await createUser({
      email: 'c1-buyer@immovision.io',
      role: UserRole.BUYER,
    });
    createdUserIds.push(agentA.id, agentB.id, buyer.id);

    // Un bien pour agentA (DRAFT) et un pour agentB, pour tester l'isolation.
    const a = await prisma.listing.create({
      data: {
        ownerId: agentA.id,
        title: 'Bien agent A (draft)',
        price: new Prisma.Decimal(500000),
        surfaceM2: new Prisma.Decimal(60),
        rooms: 3,
        bedrooms: 2,
        city: 'Lyon',
        status: 'DRAFT',
      },
    });
    const b = await prisma.listing.create({
      data: {
        ownerId: agentB.id,
        title: 'Bien agent B',
        price: new Prisma.Decimal(700000),
        surfaceM2: new Prisma.Decimal(80),
        rooms: 4,
        bedrooms: 3,
        city: 'Paris',
        status: 'ACTIVE',
      },
    });
    createdListingIds.push(a.id, b.id);
  });

  afterAll(async () => {
    await prisma.listing
      .deleteMany({ where: { id: { in: createdListingIds } } })
      .catch(() => undefined);
    await prisma.listing
      .deleteMany({ where: { ownerId: { in: createdUserIds } } })
      .catch(() => undefined);
    await prisma.user
      .deleteMany({ where: { id: { in: createdUserIds } } })
      .catch(() => undefined);
    await app.close();
  });

  describe('GET /agent/listings', () => {
    it('401 sans token', async () => {
      const res = await request(app.getHttpServer()).get('/agent/listings');
      expect(res.status).toBe(401);
    });

    it("403 si le rôle n'est pas AGENT (BUYER)", async () => {
      const res = await request(app.getHttpServer())
        .get('/agent/listings')
        .set('Authorization', `Bearer ${buyer.token}`);
      expect(res.status).toBe(403);
    });

    it("200 et ne renvoie que les biens de l'agent connecté (DRAFT inclus)", async () => {
      const res = await request(app.getHttpServer())
        .get('/agent/listings')
        .set('Authorization', `Bearer ${agentA.token}`);

      expect(res.status).toBe(200);
      const data = (
        res.body as {
          data: Array<{ id: string; ownerId: string; title: string }>;
        }
      ).data;
      expect(Array.isArray(data)).toBe(true);
      expect(data.length).toBeGreaterThanOrEqual(1);
      expect(data.every((l) => l.ownerId === agentA.id)).toBe(true);
      // Le DRAFT de l'agent est visible dans SA vue de gestion.
      expect(data.some((l) => l.title === 'Bien agent A (draft)')).toBe(true);
    });
  });

  describe('POST /listings/photos', () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );

    it('401 sans token', async () => {
      const res = await request(app.getHttpServer())
        .post('/listings/photos')
        .attach('files', png, { filename: 'p.png', contentType: 'image/png' });
      expect(res.status).toBe(401);
    });

    it('403 si non-AGENT', async () => {
      const res = await request(app.getHttpServer())
        .post('/listings/photos')
        .set('Authorization', `Bearer ${buyer.token}`)
        .attach('files', png, { filename: 'p.png', contentType: 'image/png' });
      expect(res.status).toBe(403);
    });

    it('201 et renvoie les URLs publiques des photos uploadées', async () => {
      const res = await request(app.getHttpServer())
        .post('/listings/photos')
        .set('Authorization', `Bearer ${agentA.token}`)
        .attach('files', png, { filename: 'p1.png', contentType: 'image/png' })
        .attach('files', png, { filename: 'p2.png', contentType: 'image/png' });

      expect(res.status).toBe(201);
      const urls = (res.body as { urls: string[] }).urls;
      expect(Array.isArray(urls)).toBe(true);
      expect(urls).toHaveLength(2);
      expect(urls.every((u) => u.startsWith('https://pub.example/'))).toBe(
        true,
      );
    });

    it('400 si aucun fichier', async () => {
      const res = await request(app.getHttpServer())
        .post('/listings/photos')
        .set('Authorization', `Bearer ${agentA.token}`);
      expect(res.status).toBe(400);
    });

    it('400 si type MIME non-image', async () => {
      const res = await request(app.getHttpServer())
        .post('/listings/photos')
        .set('Authorization', `Bearer ${agentA.token}`)
        .attach('files', Buffer.from('hi'), {
          filename: 'note.txt',
          contentType: 'text/plain',
        });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /listings', () => {
    it('403 si non-AGENT', async () => {
      const res = await request(app.getHttpServer())
        .post('/listings')
        .set('Authorization', `Bearer ${buyer.token}`)
        .send({
          title: 'x',
          price: 100000,
          city: 'Nice',
          surface: 50,
          rooms: 2,
          bedrooms: 1,
        });
      expect(res.status).toBe(403);
    });

    it('201 crée un bien avec ownerId dérivé du JWT (ignore agentId du body) et apparaît dans GET /agent/listings', async () => {
      const res = await request(app.getHttpServer())
        .post('/listings')
        .set('Authorization', `Bearer ${agentA.token}`)
        .send({
          title: 'Nouveau bien agent A',
          description: 'Beau bien',
          price: 850000,
          city: 'Bordeaux',
          surface: 95,
          rooms: 4,
          bedrooms: 3,
          dpe: 'B',
          parking: 1,
          balcony: true,
          images: ['https://pub.example/c1-agent-a/photo.png'],
          status: 'ACTIVE',
          // tentative de spoofing
          agentId: agentB.id,
        });

      expect(res.status).toBe(201);
      const body = res.body as {
        id: string;
        ownerId: string;
        surfaceM2: string;
        features: Record<string, unknown>;
        images: string[];
      };
      if (body.id) createdListingIds.push(body.id);
      expect(body.ownerId).toBe(agentA.id);
      expect(body.ownerId).not.toBe(agentB.id);
      // surface -> surfaceM2, extras -> features JSON
      expect(Number(body.surfaceM2)).toBe(95);
      expect(body.features).toMatchObject({ parking: 1, balcony: true });
      expect(body.images).toEqual(['https://pub.example/c1-agent-a/photo.png']);

      const listedByAgent = await request(app.getHttpServer())
        .get('/agent/listings')
        .set('Authorization', `Bearer ${agentA.token}`);
      const ids = (
        listedByAgent.body as { data: Array<{ id: string }> }
      ).data.map((l) => l.id);
      expect(ids).toContain(body.id);
    });
  });
});
