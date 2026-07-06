import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { UserRole, KycStatus, KycDocType, KycDocStatus } from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { StorageService } from './../src/storage/storage.service';
import { JwtService } from '@nestjs/jwt';

/**
 * Specs TDD — Flow KYC investisseur (RED attendu)
 * ------------------------------------------------------------------------------
 * Phase RED : aucun module `src/kyc/` n'existe (pas de controller, service,
 * module). `AppModule` (src/app.module.ts) n'importe aucun `KycModule`.
 * Les routes `POST /kyc/documents`, `GET /kyc/status` et
 * `PATCH /kyc/documents/:id/review` DOIVENT donc échouer avec un 404 Nest
 * standard ("Cannot POST /kyc/documents", etc.) — pas une erreur de
 * compilation TypeScript.
 *
 * Le schema Prisma (prisma/schema.prisma) contient DÉJÀ les modèles/enums
 * nécessaires (migration `20260627170758_init`, déjà appliquée en base) :
 *   - `User.kycStatus: KycStatus` (défaut NONE)
 *   - enum `KycStatus`   : NONE / PENDING / VERIFIED / REJECTED
 *   - modèle `KycDocument` : userId, type (KycDocType), status (KycDocStatus,
 *     défaut PENDING), fileUrl, onfidoCheckId?, reviewedAt?, expiresAt?
 *   - enum `KycDocType`   : ID_CARD / PASSPORT / PROOF_ADDR / BANK_STMT
 *   - enum `KycDocStatus` : PENDING / APPROVED / REJECTED / EXPIRED
 * Aucune migration supplémentaire n'est donc nécessaire pour cette phase RED :
 * seul le code applicatif (controller/service/module) manque.
 *
 * Note de nommage : la consigne initiale mentionnait `KycDocumentType` /
 * `KycDocumentStatus`, mais le schema réel du projet utilise `KycDocType` /
 * `KycDocStatus` (voir prisma/schema.prisma ~L120-136). Ces specs suivent le
 * nommage réel du schema pour éviter un RED de compilation accidentel lié à
 * un import d'enum inexistant.
 *
 * Rappel enum Prisma UserRole (schema.prisma ~L16) :
 *   BUYER, SELLER, AGENT, PROMOTER, PE_INVESTOR, ADMIN
 *
 * Recommandation d'architecture (non implémentée ici) :
 * Un `KycGuard` custom (sur le modèle de `RolesGuard`) serait préférable à un
 * check inline dans `InvestmentsService.create` pour gater `POST /investments`
 * — il centraliserait la règle "kycStatus === VERIFIED requis", la rendrait
 * réutilisable sur de futurs endpoints sensibles (ex: signature de documents,
 * virements), et suivrait le pattern déjà en place
 * (`@UseGuards(JwtAuthGuard, RolesGuard) @Roles(...)`) via un hypothétique
 * `@UseGuards(JwtAuthGuard, RolesGuard, KycGuard) @Roles(UserRole.PE_INVESTOR)`.
 * Un check inline dans le service reste possible mais duplique une
 * responsabilité transverse (autorisation) dans la couche métier.
 */

jest.setTimeout(30_000);

describe('KYC (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  // ---------------------------------------------------------------------
  // Helper local — aucun helper partagé n'existe dans test/ (chaque
  // *.e2e-spec.ts fait son propre bootstrap inline, voir investments.e2e-spec.ts
  // et roles-guard.e2e-spec.ts) : on suit ce pattern plutôt que d'introduire
  // un fichier utilitaire partagé non demandé.
  // ---------------------------------------------------------------------
  const createTestUser = async (params: {
    email: string;
    fullName: string;
    role: UserRole;
    kycStatus?: KycStatus;
  }) => {
    const passwordHash = await bcrypt.hash('Password123!', 12);
    const user = await prisma.user.upsert({
      where: { email: params.email },
      update: {
        role: params.role,
        kycStatus: params.kycStatus ?? KycStatus.NONE,
      },
      create: {
        email: params.email,
        passwordHash,
        fullName: params.fullName,
        role: params.role,
        kycStatus: params.kycStatus ?? KycStatus.NONE,
      },
    });
    const token = jwt.sign({ sub: user.id, email: user.email });
    return { id: user.id, token };
  };

  // Utilisateurs pour POST /kyc/documents et GET /kyc/status
  let userA: { id: string; token: string };
  let userB: { id: string; token: string };

  // Utilisateurs pour PATCH /kyc/documents/:id/review
  let adminUser: { id: string; token: string };
  let nonAdminUser: { id: string; token: string };
  let reviewSubject: { id: string; token: string };

  const createdUserIds: string[] = [];
  const createdDocumentIds: string[] = [];

  // StorageService mocké : aucun appel réseau à Supabase Storage. On vérifie le
  // câblage controller->service->DB et la persistance de storagePath.
  const uploadedPaths: string[] = [];
  const storageMock = {
    upload: jest.fn(async (params: { path: string }) => {
      uploadedPaths.push(params.path);
      return { path: params.path };
    }),
    createSignedUrl: jest.fn(async () => 'https://signed.example/kyc-doc'),
    getPublicUrl: jest.fn(() => 'https://pub.example/x'),
    remove: jest.fn(async () => undefined),
  };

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

    userA = await createTestUser({
      email: 'kyc-user-a@immovision.io',
      fullName: 'Kyc User A',
      role: UserRole.PE_INVESTOR,
    });
    createdUserIds.push(userA.id);

    userB = await createTestUser({
      email: 'kyc-user-b@immovision.io',
      fullName: 'Kyc User B',
      role: UserRole.PE_INVESTOR,
    });
    createdUserIds.push(userB.id);

    adminUser = await createTestUser({
      email: 'kyc-admin@immovision.io',
      fullName: 'Kyc Admin',
      role: UserRole.ADMIN,
    });
    createdUserIds.push(adminUser.id);

    nonAdminUser = await createTestUser({
      email: 'kyc-non-admin@immovision.io',
      fullName: 'Kyc Non Admin',
      role: UserRole.PE_INVESTOR,
    });
    createdUserIds.push(nonAdminUser.id);

    reviewSubject = await createTestUser({
      email: 'kyc-review-subject@immovision.io',
      fullName: 'Kyc Review Subject',
      role: UserRole.PE_INVESTOR,
    });
    createdUserIds.push(reviewSubject.id);
  });

  afterAll(async () => {
    if (createdDocumentIds.length > 0) {
      await prisma.kycDocument
        .deleteMany({ where: { id: { in: createdDocumentIds } } })
        .catch(() => undefined);
    }
    await prisma.kycDocument
      .deleteMany({ where: { userId: { in: createdUserIds } } })
      .catch(() => undefined);
    await prisma.user
      .deleteMany({ where: { id: { in: createdUserIds } } })
      .catch(() => undefined);
    await app.close();
  });

  // =========================================================================
  // POST /kyc/documents
  // =========================================================================
  describe('POST /kyc/documents', () => {
    it('retourne 401 Unauthorized sans Bearer token', async () => {
      const res = await request(app.getHttpServer())
        .post('/kyc/documents')
        .send({
          type: KycDocType.ID_CARD,
          fileUrl: 'https://storage.example.com/id-card.png',
        });

      expect(res.status).toBe(401);
    });

    it("retourne 201 et crée un KycDocument PENDING pour l'utilisateur authentifié (userId dérivé du JWT, pas du body)", async () => {
      const res = await request(app.getHttpServer())
        .post('/kyc/documents')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          type: KycDocType.ID_CARD,
          fileUrl: 'https://storage.example.com/id-card-a.png',
          // Tentative de spoofing : userId d'un autre utilisateur dans le body.
          userId: userB.id,
        });

      expect(res.status).toBe(201);

      const createdId = (res.body as { id?: string }).id;
      expect(typeof createdId).toBe('string');
      if (createdId) createdDocumentIds.push(createdId);

      const docInDb = await prisma.kycDocument.findUnique({
        where: { id: createdId },
      });
      expect(docInDb).not.toBeNull();
      expect(docInDb?.userId).toBe(userA.id);
      expect(docInDb?.userId).not.toBe(userB.id);
      expect(docInDb?.status).toBe(KycDocStatus.PENDING);
      expect(docInDb?.type).toBe(KycDocType.ID_CARD);
    });

    it('passe User.kycStatus à PENDING si il était NONE avant soumission', async () => {
      const fresh = await createTestUser({
        email: 'kyc-fresh-user@immovision.io',
        fullName: 'Kyc Fresh User',
        role: UserRole.PE_INVESTOR,
        kycStatus: KycStatus.NONE,
      });
      createdUserIds.push(fresh.id);

      const before = await prisma.user.findUnique({ where: { id: fresh.id } });
      expect(before?.kycStatus).toBe(KycStatus.NONE);

      const res = await request(app.getHttpServer())
        .post('/kyc/documents')
        .set('Authorization', `Bearer ${fresh.token}`)
        .send({
          type: KycDocType.PROOF_ADDR,
          fileUrl: 'https://storage.example.com/proof-addr.png',
        });

      expect(res.status).toBe(201);
      const createdId = (res.body as { id?: string }).id;
      if (createdId) createdDocumentIds.push(createdId);

      const after = await prisma.user.findUnique({ where: { id: fresh.id } });
      expect(after?.kycStatus).toBe(KycStatus.PENDING);
    });

    it(// Ambiguïté documentée : la consigne métier ne précise pas explicitement
    // ce qui doit se passer si un utilisateur DÉJÀ VERIFIED soumet un
    // nouveau document (ex: renouvellement d'une pièce d'identité expirée).
    // Décision retenue ici : kycStatus VERIFIED ne doit PAS régresser
    // automatiquement à PENDING sur simple soumission d'un document
    // additionnel — seule une action de review explicite (REJECTED sur un
    // document déjà APPROVED, ou expiration) devrait pouvoir faire perdre
    // le statut VERIFIED. Rationale : un investisseur déjà validé ne doit
    // pas perdre sa capacité à investir simplement parce qu'il met à jour
    // un justificatif de manière proactive — cela créerait une régression
    // d'UX pénalisante et une surface d'attaque (un tiers pourrait
    // temporairement "bloquer" un investisseur VERIFIED en lui faisant
    // soumettre un document, si un attaquant avait accès à son compte).
    'ne fait PAS repasser à PENDING un utilisateur déjà VERIFIED qui soumet un nouveau document', async () => {
      const verifiedUser = await createTestUser({
        email: 'kyc-already-verified@immovision.io',
        fullName: 'Kyc Already Verified',
        role: UserRole.PE_INVESTOR,
        kycStatus: KycStatus.VERIFIED,
      });
      createdUserIds.push(verifiedUser.id);

      const res = await request(app.getHttpServer())
        .post('/kyc/documents')
        .set('Authorization', `Bearer ${verifiedUser.token}`)
        .send({
          type: KycDocType.BANK_STMT,
          fileUrl: 'https://storage.example.com/bank-stmt.png',
        });

      expect(res.status).toBe(201);
      const createdId = (res.body as { id?: string }).id;
      if (createdId) createdDocumentIds.push(createdId);

      const after = await prisma.user.findUnique({
        where: { id: verifiedUser.id },
      });
      expect(after?.kycStatus).toBe(KycStatus.VERIFIED);
    });

    it('retourne 400 Bad Request si type est manquant', async () => {
      const res = await request(app.getHttpServer())
        .post('/kyc/documents')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ fileUrl: 'https://storage.example.com/doc.png' });

      expect(res.status).toBe(400);
    });

    it('retourne 400 Bad Request si fileUrl est manquant', async () => {
      const res = await request(app.getHttpServer())
        .post('/kyc/documents')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ type: KycDocType.ID_CARD });

      expect(res.status).toBe(400);
    });

    it('retourne 400 Bad Request si type est hors enum KycDocType', async () => {
      const res = await request(app.getHttpServer())
        .post('/kyc/documents')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          type: 'DRIVER_LICENSE',
          fileUrl: 'https://storage.example.com/doc.png',
        });

      expect(res.status).toBe(400);
    });
  });

  // =========================================================================
  // POST /kyc/documents/upload (upload réel vers bucket privé)
  // =========================================================================
  describe('POST /kyc/documents/upload', () => {
    // `FileTypeValidator` (NestJS 11) valide par magic numbers via `file-type`,
    // pas par le mimetype déclaré par le client (plus robuste). On fournit donc
    // un vrai PNG 1×1 (signature 89 50 4E 47) que file-type reconnaît.
    const validPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );

    it('retourne 401 Unauthorized sans Bearer token', async () => {
      const res = await request(app.getHttpServer())
        .post('/kyc/documents/upload')
        .field('type', KycDocType.ID_CARD)
        .attach('file', validPng, {
          filename: 'id.png',
          contentType: 'image/png',
        });

      expect(res.status).toBe(401);
    });

    it('retourne 201, uploade dans le bucket privé, persiste storagePath et renvoie une URL signée', async () => {
      const uploader = await createTestUser({
        email: 'kyc-upload-user@immovision.io',
        fullName: 'Kyc Upload User',
        role: UserRole.PE_INVESTOR,
        kycStatus: KycStatus.NONE,
      });
      createdUserIds.push(uploader.id);

      const res = await request(app.getHttpServer())
        .post('/kyc/documents/upload')
        .set('Authorization', `Bearer ${uploader.token}`)
        .field('type', KycDocType.ID_CARD)
        .attach('file', validPng, {
          filename: 'id.png',
          contentType: 'image/png',
        });

      expect(res.status).toBe(201);
      const body = res.body as {
        id?: string;
        signedUrl?: string;
        storagePath?: string;
      };
      expect(typeof body.id).toBe('string');
      expect(body.signedUrl).toBe('https://signed.example/kyc-doc');
      // storagePath est un détail interne, jamais exposé dans la réponse.
      expect(body).not.toHaveProperty('storagePath');
      if (body.id) createdDocumentIds.push(body.id);

      const docInDb = await prisma.kycDocument.findUnique({
        where: { id: body.id },
      });
      expect(docInDb?.status).toBe(KycDocStatus.PENDING);
      expect(docInDb?.storagePath).toEqual(
        expect.stringContaining(uploader.id),
      );

      // Première soumission : NONE -> PENDING.
      const after = await prisma.user.findUnique({
        where: { id: uploader.id },
      });
      expect(after?.kycStatus).toBe(KycStatus.PENDING);
    });

    it("retourne 400 si aucun fichier n'est fourni", async () => {
      const res = await request(app.getHttpServer())
        .post('/kyc/documents/upload')
        .set('Authorization', `Bearer ${userA.token}`)
        .field('type', KycDocType.ID_CARD);

      expect(res.status).toBe(400);
    });

    it('retourne 400 si le type MIME du fichier est refusé', async () => {
      const res = await request(app.getHttpServer())
        .post('/kyc/documents/upload')
        .set('Authorization', `Bearer ${userA.token}`)
        .field('type', KycDocType.ID_CARD)
        .attach('file', Buffer.from('hello'), {
          filename: 'note.txt',
          contentType: 'text/plain',
        });

      expect(res.status).toBe(400);
    });
  });

  // =========================================================================
  // GET /kyc/status
  // =========================================================================
  describe('GET /kyc/status', () => {
    it('retourne 401 Unauthorized sans Bearer token', async () => {
      const res = await request(app.getHttpServer()).get('/kyc/status');

      expect(res.status).toBe(401);
    });

    it("retourne 200 avec le kycStatus et les KycDocument de l'utilisateur connecté uniquement (isolation)", async () => {
      const owner = await createTestUser({
        email: 'kyc-status-owner@immovision.io',
        fullName: 'Kyc Status Owner',
        role: UserRole.PE_INVESTOR,
        kycStatus: KycStatus.PENDING,
      });
      createdUserIds.push(owner.id);

      const stranger = await createTestUser({
        email: 'kyc-status-stranger@immovision.io',
        fullName: 'Kyc Status Stranger',
        role: UserRole.PE_INVESTOR,
      });
      createdUserIds.push(stranger.id);

      const ownerDoc = await prisma.kycDocument.create({
        data: {
          userId: owner.id,
          type: KycDocType.ID_CARD,
          fileUrl: 'https://storage.example.com/owner-id.png',
          status: KycDocStatus.PENDING,
        },
      });
      createdDocumentIds.push(ownerDoc.id);

      const strangerDoc = await prisma.kycDocument.create({
        data: {
          userId: stranger.id,
          type: KycDocType.PASSPORT,
          fileUrl: 'https://storage.example.com/stranger-passport.png',
          status: KycDocStatus.PENDING,
        },
      });
      createdDocumentIds.push(strangerDoc.id);

      const res = await request(app.getHttpServer())
        .get('/kyc/status')
        .set('Authorization', `Bearer ${owner.token}`);

      expect(res.status).toBe(200);

      const body = res.body as {
        kycStatus?: string;
        documents?: Array<{ id: string; userId?: string }>;
      };
      expect(body.kycStatus).toBe(KycStatus.PENDING);
      expect(Array.isArray(body.documents)).toBe(true);

      const returnedIds = (body.documents ?? []).map((d) => d.id);
      expect(returnedIds).toContain(ownerDoc.id);
      expect(returnedIds).not.toContain(strangerDoc.id);
    });

    it("n'expose PAS reviewedBy (id admin, donnée interne AML) à l'investisseur", async () => {
      const owner = await createTestUser({
        email: 'kyc-status-no-reviewedby@immovision.io',
        fullName: 'Kyc Status No ReviewedBy',
        role: UserRole.PE_INVESTOR,
        kycStatus: KycStatus.VERIFIED,
      });
      createdUserIds.push(owner.id);

      const reviewedDoc = await prisma.kycDocument.create({
        data: {
          userId: owner.id,
          type: KycDocType.ID_CARD,
          fileUrl: 'https://storage.example.com/reviewed-doc.png',
          status: KycDocStatus.APPROVED,
          reviewedAt: new Date(),
          reviewedBy: adminUser.id,
        },
      });
      createdDocumentIds.push(reviewedDoc.id);

      const res = await request(app.getHttpServer())
        .get('/kyc/status')
        .set('Authorization', `Bearer ${owner.token}`);

      expect(res.status).toBe(200);
      const body = res.body as { documents?: Array<Record<string, unknown>> };
      const doc = (body.documents ?? []).find((d) => d.id === reviewedDoc.id);
      expect(doc).toBeDefined();
      expect(doc).not.toHaveProperty('reviewedBy');
    });
  });

  // =========================================================================
  // PATCH /kyc/documents/:id/review
  // =========================================================================
  describe('PATCH /kyc/documents/:id/review', () => {
    it('retourne 401 Unauthorized sans Bearer token', async () => {
      const doc = await prisma.kycDocument.create({
        data: {
          userId: reviewSubject.id,
          type: KycDocType.ID_CARD,
          fileUrl: 'https://storage.example.com/review-unauth.png',
          status: KycDocStatus.PENDING,
        },
      });
      createdDocumentIds.push(doc.id);

      const res = await request(app.getHttpServer())
        .patch(`/kyc/documents/${doc.id}/review`)
        .send({ status: KycDocStatus.APPROVED });

      expect(res.status).toBe(401);
    });

    it("retourne 403 Forbidden si l'utilisateur authentifié n'est pas ADMIN (PE_INVESTOR)", async () => {
      const doc = await prisma.kycDocument.create({
        data: {
          userId: reviewSubject.id,
          type: KycDocType.ID_CARD,
          fileUrl: 'https://storage.example.com/review-403.png',
          status: KycDocStatus.PENDING,
        },
      });
      createdDocumentIds.push(doc.id);

      const res = await request(app.getHttpServer())
        .patch(`/kyc/documents/${doc.id}/review`)
        .set('Authorization', `Bearer ${nonAdminUser.token}`)
        .send({ status: KycDocStatus.APPROVED });

      expect(res.status).toBe(403);
    });

    it('retourne 200 et un ADMIN peut passer un document à APPROVED', async () => {
      const doc = await prisma.kycDocument.create({
        data: {
          userId: reviewSubject.id,
          type: KycDocType.PASSPORT,
          fileUrl: 'https://storage.example.com/review-approve.png',
          status: KycDocStatus.PENDING,
        },
      });
      createdDocumentIds.push(doc.id);

      const res = await request(app.getHttpServer())
        .patch(`/kyc/documents/${doc.id}/review`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({ status: KycDocStatus.APPROVED });

      expect(res.status).toBe(200);

      // Traçabilité admin (AML/LCB-FT) : reviewedBy renseigné avec l'id de
      // l'admin authentifié, exposé dans la réponse et persisté en base.
      expect((res.body as { reviewedBy?: string }).reviewedBy).toBe(
        adminUser.id,
      );

      const docInDb = await prisma.kycDocument.findUnique({
        where: { id: doc.id },
      });
      expect(docInDb?.status).toBe(KycDocStatus.APPROVED);
      expect(docInDb?.reviewedBy).toBe(adminUser.id);
    });

    it('retourne 200 et un ADMIN peut passer un document à REJECTED', async () => {
      const doc = await prisma.kycDocument.create({
        data: {
          userId: reviewSubject.id,
          type: KycDocType.BANK_STMT,
          fileUrl: 'https://storage.example.com/review-reject.png',
          status: KycDocStatus.PENDING,
        },
      });
      createdDocumentIds.push(doc.id);

      const res = await request(app.getHttpServer())
        .patch(`/kyc/documents/${doc.id}/review`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({ status: KycDocStatus.REJECTED });

      expect(res.status).toBe(200);

      // reviewedBy renseigné aussi sur un refus explicite.
      expect((res.body as { reviewedBy?: string }).reviewedBy).toBe(
        adminUser.id,
      );

      const docInDb = await prisma.kycDocument.findUnique({
        where: { id: doc.id },
      });
      expect(docInDb?.status).toBe(KycDocStatus.REJECTED);
      expect(docInDb?.reviewedBy).toBe(adminUser.id);
    });

    it('un document jamais review a reviewedBy null (défaut, aucune trace admin)', async () => {
      const doc = await prisma.kycDocument.create({
        data: {
          userId: reviewSubject.id,
          type: KycDocType.ID_CARD,
          fileUrl: 'https://storage.example.com/never-reviewed.png',
          status: KycDocStatus.PENDING,
        },
      });
      createdDocumentIds.push(doc.id);

      const docInDb = await prisma.kycDocument.findUnique({
        where: { id: doc.id },
      });
      expect(docInDb?.reviewedBy).toBeNull();
      expect(docInDb?.reviewedAt).toBeNull();
    });

    it("retourne 404 Not Found si l'id de document n'existe pas", async () => {
      const nonExistentDocId = '9f8b6e2a-1c3d-4e5f-8a7b-0c1d2e3f4a5b';

      const res = await request(app.getHttpServer())
        .patch(`/kyc/documents/${nonExistentDocId}/review`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({ status: KycDocStatus.APPROVED });

      expect(res.status).toBe(404);
    });

    it('retourne 400 Bad Request si status envoyé est invalide (hors enum KycDocStatus)', async () => {
      const doc = await prisma.kycDocument.create({
        data: {
          userId: reviewSubject.id,
          type: KycDocType.ID_CARD,
          fileUrl: 'https://storage.example.com/review-bad-status.png',
          status: KycDocStatus.PENDING,
        },
      });
      createdDocumentIds.push(doc.id);

      const res = await request(app.getHttpServer())
        .patch(`/kyc/documents/${doc.id}/review`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({ status: 'APPROVED_FOREVER' });

      expect(res.status).toBe(400);
    });

    describe('Scénario complet — complétion kycStatus VERIFIED', () => {
      it(
        "kycStatus reste non-VERIFIED tant qu'un seul des deux documents requis " +
          '(identité + PROOF_ADDR) est APPROVED, puis devient VERIFIED quand les deux le sont',
        async () => {
          const candidate = await createTestUser({
            email: 'kyc-completion-candidate@immovision.io',
            fullName: 'Kyc Completion Candidate',
            role: UserRole.PE_INVESTOR,
            kycStatus: KycStatus.PENDING,
          });
          createdUserIds.push(candidate.id);

          const idCardDoc = await prisma.kycDocument.create({
            data: {
              userId: candidate.id,
              type: KycDocType.ID_CARD,
              fileUrl: 'https://storage.example.com/completion-id-card.png',
              status: KycDocStatus.PENDING,
            },
          });
          createdDocumentIds.push(idCardDoc.id);

          const proofAddrDoc = await prisma.kycDocument.create({
            data: {
              userId: candidate.id,
              type: KycDocType.PROOF_ADDR,
              fileUrl: 'https://storage.example.com/completion-proof-addr.png',
              status: KycDocStatus.PENDING,
            },
          });
          createdDocumentIds.push(proofAddrDoc.id);

          // Approuve seulement ID_CARD → kycStatus doit rester non-VERIFIED.
          const res1 = await request(app.getHttpServer())
            .patch(`/kyc/documents/${idCardDoc.id}/review`)
            .set('Authorization', `Bearer ${adminUser.token}`)
            .send({ status: KycDocStatus.APPROVED });

          expect(res1.status).toBe(200);

          const afterFirstApproval = await prisma.user.findUnique({
            where: { id: candidate.id },
          });
          expect(afterFirstApproval?.kycStatus).not.toBe(KycStatus.VERIFIED);

          // Approuve ensuite PROOF_ADDR → kycStatus doit devenir VERIFIED.
          const res2 = await request(app.getHttpServer())
            .patch(`/kyc/documents/${proofAddrDoc.id}/review`)
            .set('Authorization', `Bearer ${adminUser.token}`)
            .send({ status: KycDocStatus.APPROVED });

          expect(res2.status).toBe(200);

          const afterSecondApproval = await prisma.user.findUnique({
            where: { id: candidate.id },
          });
          expect(afterSecondApproval?.kycStatus).toBe(KycStatus.VERIFIED);
        },
      );

      it('kycStatus ne passe PAS à VERIFIED si seul un ID_CARD est APPROVED (sans PROOF_ADDR)', async () => {
        const soloCandidate = await createTestUser({
          email: 'kyc-solo-id-card@immovision.io',
          fullName: 'Kyc Solo Id Card',
          role: UserRole.PE_INVESTOR,
          kycStatus: KycStatus.PENDING,
        });
        createdUserIds.push(soloCandidate.id);

        const idCardDoc = await prisma.kycDocument.create({
          data: {
            userId: soloCandidate.id,
            type: KycDocType.ID_CARD,
            fileUrl: 'https://storage.example.com/solo-id-card.png',
            status: KycDocStatus.PENDING,
          },
        });
        createdDocumentIds.push(idCardDoc.id);

        const res = await request(app.getHttpServer())
          .patch(`/kyc/documents/${idCardDoc.id}/review`)
          .set('Authorization', `Bearer ${adminUser.token}`)
          .send({ status: KycDocStatus.APPROVED });

        expect(res.status).toBe(200);

        const after = await prisma.user.findUnique({
          where: { id: soloCandidate.id },
        });
        expect(after?.kycStatus).not.toBe(KycStatus.VERIFIED);
      });
    });
  });
});
