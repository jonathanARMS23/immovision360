import { Test, TestingModule } from '@nestjs/testing';
import { LeadSource, ListingType } from '@prisma/client';
import { EstimateService } from './estimate.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdHocEstimate,
  MarketAnalysisService,
  PropertyCondition,
} from './market-analysis.service';
import { EstimateLeadDto } from './dto/estimate.dto';

/**
 * Specs unitaires E1 — EstimateService.
 * PrismaService et MarketAnalysisService mockés.
 */
describe('EstimateService', () => {
  let service: EstimateService;

  const prismaMock = { contactRequest: { create: jest.fn() } };
  const marketMock = { estimateAdHoc: jest.fn() };

  const fakeEstimate: AdHocEstimate = {
    estimate: {
      low: 850_000,
      mid: 1_000_000,
      high: 1_150_000,
      confidence: 0.7,
      model: 'heuristic',
    },
    pricePerM2: 10_000,
    comparablesCount: 3,
    neighborhoodAvgPricePerM2: 10_000,
    condition: PropertyCondition.GOOD,
    conditionFactor: 1.0,
    basedOn: 'comparables',
    disclaimer: 'Estimation indicative…',
    generatedAt: '2026-07-06T00:00:00.000Z',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        EstimateService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: MarketAnalysisService, useValue: marketMock },
      ],
    }).compile();
    service = moduleRef.get(EstimateService);
    marketMock.estimateAdHoc.mockResolvedValue(fakeEstimate);
    prismaMock.contactRequest.create.mockImplementation(({ data }) => ({
      id: 'lead-1',
      status: 'NEW',
      ...data,
    }));
  });

  it('estimate() délègue au moteur avec le type par défaut SALE', async () => {
    const res = await service.estimate({ city: 'Paris', surface: 100 });
    expect(marketMock.estimateAdHoc).toHaveBeenCalledWith(
      expect.objectContaining({
        city: 'Paris',
        surface: 100,
        type: ListingType.SALE,
      }),
    );
    expect(res).toBe(fakeEstimate);
  });

  describe('captureLead()', () => {
    const dto: EstimateLeadDto = {
      city: 'Paris',
      postalCode: '75011',
      surface: 100,
      rooms: 4,
      name: 'Jean Dupont',
      email: 'jean@example.com',
      phone: '+33612345678',
    };

    it('recalcule l’estimation côté serveur puis crée un ContactRequest ESTIMATE', async () => {
      const res = await service.captureLead(dto);

      expect(marketMock.estimateAdHoc).toHaveBeenCalledTimes(1);
      expect(prismaMock.contactRequest.create).toHaveBeenCalledTimes(1);

      const data = prismaMock.contactRequest.create.mock.calls[0][0].data;
      expect(data.source).toBe(LeadSource.ESTIMATE);
      expect(data.listingId).toBeNull();
      expect(data.name).toBe('Jean Dupont');
      expect(data.email).toBe('jean@example.com');
      expect(data.phone).toBe('+33612345678');
      expect(data.message).toContain('estimation');
      expect(data.metadata.estimate.mid).toBe(1_000_000);
      expect(data.metadata.input.city).toBe('Paris');

      expect(res.leadId).toBe('lead-1');
      expect(res.status).toBe('NEW');
      expect(res.estimate).toBe(fakeEstimate);
    });

    it('phone optionnel → null', async () => {
      await service.captureLead({ ...dto, phone: undefined });
      const data = prismaMock.contactRequest.create.mock.calls[0][0].data;
      expect(data.phone).toBeNull();
    });
  });
});
