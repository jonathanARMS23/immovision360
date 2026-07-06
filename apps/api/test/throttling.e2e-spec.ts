import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';

/**
 * Specs TDD (RED) — Rate limiting via @nestjs/throttler
 * ------------------------------------------------------
 * Périmètre :
 *  - POST /ai/chat          : 10 req/min PAR UTILISATEUR (tracker = userId si JWT présent, sinon IP)
 *  - GET  /listings         : 60 req/min PAR IP (endpoint public, pas d'auth)
 *  - GET  /search           : 60 req/min PAR IP (endpoint public, pas d'auth)
 *
 * Justification de la limite publique (60 req/min/IP) :
 *  - Ce sont des endpoints de consultation grand public (recherche + listing), consommés par
 *    des utilisateurs anonymes et scrapés potentiellement par des bots/agrégateurs immobiliers.
 *  - 60 req/min = 1 req/sec en moyenne : largement suffisant pour un usage humain normal
 *    (navigation + filtres + pagination) tout en bloquant le scraping agressif / brute force.
 *  - Cohérent avec la limite stricte de /ai/chat (10/min) qui protège une ressource coûteuse
 *    (inférence LLM Ollama) nécessitant une garde plus serrée que la lecture DB simple.
 *
 * Pré-requis d'implémentation attendus (NON codés ici — ce fichier doit être RED) :
 *  1. `npm install @nestjs/throttler`
 *  2. `ThrottlerModule.forRoot([{ ttl: 60000, limit: 60 }])` importé dans AppModule (limite globale
 *     par défaut = garde-fou public), avec `APP_GUARD` -> ThrottlerGuard global.
 *  3. Sur AiController#chat : `@Throttle({ default: { limit: 10, ttl: 60000 } })`, et un tracker
 *     custom (`ThrottlerGuard.getTracker` surchargé, ou guard dédié) qui retourne l'userId extrait
 *     du JWT (req.user.id) si présent, sinon req.ip — pour un vrai rate limit "par utilisateur"
 *     sur un endpoint non protégé par JwtAuthGuard.
 *  4. Sur ListingsController#findAll et SearchController#search : configuration explicite
 *     `@Throttle({ default: { limit: 60, ttl: 60000 } })` (ou héritage de la limite globale
 *     ci-dessus si elle est fixée à 60/60000 par défaut).
 *  5. Le format de réponse 429 doit rester cohérent avec le format d'erreur standard NestJS
 *     déjà utilisé par le reste de l'API (aucun ExceptionFilter custom présent actuellement dans
 *     src/ -> donc { statusCode: 429, message: string, error?: string }), voir vérification
 *     dans `expectStandardErrorShape` ci-dessous.
 *
 * Tant que @nestjs/throttler n'est pas installé et configuré, TOUTES les requêtes reçoivent un
 * 2xx/4xx "métier" mais jamais de 429 -> les tests ci-dessous échouent (RED).
 */

function expectStandardErrorShape(body: unknown, expectedStatus: number) {
  expect(body).toHaveProperty('statusCode', expectedStatus);
  expect(body).toHaveProperty('message');
}

// Les specs enchaînent 60-61+ requêtes HTTP réelles par test (nécessaire pour dépasser les
// seuils de rate limiting) : le timeout par défaut de Jest (5s) est insuffisant.
jest.setTimeout(30_000);

describe('Rate limiting (e2e) — @nestjs/throttler', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const testUser = {
    email: 'throttle-test-user@immovision.io',
    password: 'Password123!',
    fullName: 'Throttle Test User',
  };

  let userToken: string;
  let userId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();

    prisma = moduleFixture.get(PrismaService);
    jwt = moduleFixture.get(JwtService);

    // Prépare un utilisateur réel pour simuler un tracker "par utilisateur" via JWT,
    // conformément aux conventions d'auth existantes (JwtStrategy attend un user en DB).
    const passwordHash = await bcrypt.hash(testUser.password, 12);
    const user = await prisma.user.upsert({
      where: { email: testUser.email },
      update: {},
      create: {
        email: testUser.email,
        passwordHash,
        fullName: testUser.fullName,
      },
    });
    userId = user.id;
    userToken = jwt.sign({ sub: user.id, email: user.email });
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    await app.close();
  });

  describe('POST /ai/chat — 10 req/min par utilisateur', () => {
    const payload = { message: 'Quelle est la vue depuis le salon ?' };

    it('autorise les 10 premières requêtes de la minute pour un même utilisateur authentifié', async () => {
      for (let i = 0; i < 10; i++) {
        const res = await request(app.getHttpServer())
          .post('/ai/chat')
          .set('Authorization', `Bearer ${userToken}`)
          .send(payload);

        // On accepte 200 (Ollama dispo) ou 503 (Ollama indisponible en environnement de test) —
        // ce qui compte ici est l'ABSENCE de 429 tant que le quota n'est pas dépassé.
        expect(res.status).not.toBe(429);
      }
    });

    it('renvoie 429 Too Many Requests à la 11e requête dans la même minute pour le même utilisateur', async () => {
      let lastResponse: request.Response | undefined;

      for (let i = 0; i < 11; i++) {
        lastResponse = await request(app.getHttpServer())
          .post('/ai/chat')
          .set('Authorization', `Bearer ${userToken}`)
          .send(payload);
      }

      expect(lastResponse?.status).toBe(429);
      expectStandardErrorShape(lastResponse?.body, 429);
    });

    it('le rate limit est bien isolé par utilisateur (un autre utilisateur/IP garde son propre quota)', async () => {
      // Épuise le quota de userToken
      for (let i = 0; i < 10; i++) {
        await request(app.getHttpServer())
          .post('/ai/chat')
          .set('Authorization', `Bearer ${userToken}`)
          .send(payload);
      }
      const exhausted = await request(app.getHttpServer())
        .post('/ai/chat')
        .set('Authorization', `Bearer ${userToken}`)
        .send(payload);
      expect(exhausted.status).toBe(429);

      // Une requête anonyme (sans JWT, tracker = IP différente en théorie du user ci-dessus)
      // ne doit pas être immédiatement bloquée par le quota de l'utilisateur authentifié.
      const anonymous = await request(app.getHttpServer())
        .post('/ai/chat')
        .send(payload);
      expect(anonymous.status).not.toBe(429);
    });

    it('le message 429 est explicite (ex: "ARIA_RATE_LIMITED" ou équivalent) pour être exploitable côté front', async () => {
      let lastResponse: request.Response | undefined;
      for (let i = 0; i < 11; i++) {
        lastResponse = await request(app.getHttpServer())
          .post('/ai/chat')
          .set('Authorization', `Bearer ${userToken}`)
          .send(payload);
      }

      expect(lastResponse?.status).toBe(429);
      expect(typeof lastResponse?.body.message).toBe('string');
      expect((lastResponse?.body.message as string).length).toBeGreaterThan(0);
    });
  });

  describe('GET /listings — rate limit public 60 req/min par IP', () => {
    it('autorise les 60 premières requêtes de la minute pour un client anonyme', async () => {
      for (let i = 0; i < 60; i++) {
        const res = await request(app.getHttpServer()).get('/listings');
        expect(res.status).not.toBe(429);
      }
    });

    it('renvoie 429 Too Many Requests à la 61e requête dans la même minute', async () => {
      let lastResponse: request.Response | undefined;

      for (let i = 0; i < 61; i++) {
        lastResponse = await request(app.getHttpServer()).get('/listings');
      }

      expect(lastResponse?.status).toBe(429);
      expectStandardErrorShape(lastResponse?.body, 429);
    });

    it('le 429 est renvoyé aussi lorsque des query params de filtre sont utilisés (même bucket de throttling)', async () => {
      let lastResponse: request.Response | undefined;

      for (let i = 0; i < 61; i++) {
        lastResponse = await request(app.getHttpServer()).get(
          '/listings?type=VENTE&city=Paris',
        );
      }

      expect(lastResponse?.status).toBe(429);
    });
  });

  describe('GET /search — rate limit public 60 req/min par IP', () => {
    it('autorise les 60 premières requêtes de la minute pour un client anonyme', async () => {
      for (let i = 0; i < 60; i++) {
        const res = await request(app.getHttpServer()).get('/search?q=paris');
        expect(res.status).not.toBe(429);
      }
    });

    it('renvoie 429 Too Many Requests à la 61e requête dans la même minute', async () => {
      let lastResponse: request.Response | undefined;

      for (let i = 0; i < 61; i++) {
        lastResponse = await request(app.getHttpServer()).get(
          '/search?q=paris',
        );
      }

      expect(lastResponse?.status).toBe(429);
      expectStandardErrorShape(lastResponse?.body, 429);
    });
  });

  describe("Cohérence du format de réponse 429 avec le reste de l'API", () => {
    it("le corps 429 suit le même format que les autres erreurs HTTP de l'API (statusCode, message)", async () => {
      let throttled: request.Response | undefined;
      for (let i = 0; i < 61; i++) {
        throttled = await request(app.getHttpServer()).get('/search?q=paris');
      }

      // Référence : format d'erreur standard NestJS déjà observé sur les erreurs 404/400
      // existantes de l'API (ex: NotFoundException sur GET /listings/:id inconnu).
      const reference = await request(app.getHttpServer()).get(
        '/listings/00000000-0000-0000-0000-000000000000',
      );

      expect(Object.keys(throttled?.body ?? {}).sort()).toEqual(
        expect.arrayContaining(['statusCode', 'message']),
      );
      expect(typeof throttled?.body.statusCode).toBe(
        typeof reference.body.statusCode,
      );
      expect(typeof throttled?.body.message).toBe(
        typeof reference.body.message,
      );
    });

    it('le header standard Retry-After (ou X-RateLimit-*) est présent sur une réponse 429', async () => {
      let lastResponse: request.Response | undefined;
      for (let i = 0; i < 61; i++) {
        lastResponse = await request(app.getHttpServer()).get(
          '/search?q=paris',
        );
      }

      const headers = lastResponse?.headers ?? {};
      const hasRateLimitHeader =
        'retry-after' in headers ||
        'x-ratelimit-limit' in headers ||
        'x-ratelimit-remaining' in headers;

      expect(hasRateLimitHeader).toBe(true);
    });
  });
});
