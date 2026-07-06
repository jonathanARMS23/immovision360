import { Test, TestingModule } from '@nestjs/testing';
import { LeadSource, LeadStatus } from '@prisma/client';
import { AgentService } from './agent.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Specs unitaires #21 — AgentService.getLeads.
 * PrismaService mocké : on vérifie le where (rattachement par listing.ownerId),
 * les agrégats status/source et la définition du taux de réponse.
 */
describe('AgentService', () => {
  let service: AgentService;

  const prismaMock = {
    contactRequest: {
      findMany: jest.fn(),
      count: jest.fn(),
      groupBy: jest.fn(),
    },
  };

  const AGENT_ID = 'agent-1';

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        AgentService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();
    service = moduleRef.get(AgentService);
  });

  it('filtre les leads par listing.ownerId = agent', async () => {
    prismaMock.contactRequest.findMany.mockResolvedValue([]);
    prismaMock.contactRequest.count.mockResolvedValue(0);
    prismaMock.contactRequest.groupBy.mockResolvedValue([]);

    await service.getLeads(AGENT_ID);

    const where = prismaMock.contactRequest.findMany.mock.calls[0][0].where;
    expect(where).toEqual({ listing: { is: { ownerId: AGENT_ID } } });
  });

  it('agrège status/source avec des clés complètes à zéro par défaut', async () => {
    prismaMock.contactRequest.findMany.mockResolvedValue([]);
    prismaMock.contactRequest.count.mockResolvedValue(4);
    prismaMock.contactRequest.groupBy
      .mockResolvedValueOnce([
        { status: LeadStatus.NEW, _count: { _all: 1 } },
        { status: LeadStatus.CONTACTED, _count: { _all: 2 } },
        { status: LeadStatus.CONVERTED, _count: { _all: 1 } },
      ])
      .mockResolvedValueOnce([
        { source: LeadSource.CONTACT, _count: { _all: 3 } },
        { source: LeadSource.OFFER, _count: { _all: 1 } },
      ]);

    const res = await service.getLeads(AGENT_ID);

    expect(res.stats.byStatus).toEqual({
      NEW: 1,
      CONTACTED: 2,
      CONVERTED: 1,
      CLOSED: 0,
    });
    expect(res.stats.bySource).toEqual({ CONTACT: 3, OFFER: 1, ESTIMATE: 0 });
    expect(res.stats.total).toBe(4);
  });

  it('taux de réponse = part des leads non-NEW (3/4 → 75%)', async () => {
    prismaMock.contactRequest.findMany.mockResolvedValue([]);
    prismaMock.contactRequest.count.mockResolvedValue(4);
    prismaMock.contactRequest.groupBy
      .mockResolvedValueOnce([{ status: LeadStatus.NEW, _count: { _all: 1 } }])
      .mockResolvedValueOnce([]);

    const res = await service.getLeads(AGENT_ID);
    expect(res.stats.responseRatePct).toBe(75);
  });

  it('taux de réponse = 0 si aucun lead', async () => {
    prismaMock.contactRequest.findMany.mockResolvedValue([]);
    prismaMock.contactRequest.count.mockResolvedValue(0);
    prismaMock.contactRequest.groupBy.mockResolvedValue([]);

    const res = await service.getLeads(AGENT_ID);
    expect(res.stats.responseRatePct).toBe(0);
    expect(res.data).toEqual([]);
  });

  it('mappe les leads (offerAmount Decimal → number, listing inclus) + pagination', async () => {
    prismaMock.contactRequest.findMany.mockResolvedValue([
      {
        id: 'l1',
        name: 'Jean',
        email: 'jean@x.io',
        phone: null,
        source: LeadSource.OFFER,
        status: LeadStatus.NEW,
        offerAmount: { toString: () => '1200000' }, // simulate Prisma.Decimal
        createdAt: new Date('2026-07-06T00:00:00Z'),
        listing: { id: 'list-1', title: 'Penthouse' },
      },
    ]);
    prismaMock.contactRequest.count.mockResolvedValue(1);
    prismaMock.contactRequest.groupBy.mockResolvedValue([]);

    const res = await service.getLeads(AGENT_ID, 2, 10);

    expect(res.data[0].offerAmount).toBe(1_200_000);
    expect(res.data[0].listing).toEqual({ id: 'list-1', title: 'Penthouse' });
    expect(res.meta).toEqual({ total: 1, page: 2, limit: 10, totalPages: 1 });
    // pagination transmise à Prisma
    const args = prismaMock.contactRequest.findMany.mock.calls[0][0];
    expect(args.skip).toBe(10);
    expect(args.take).toBe(10);
  });
});
