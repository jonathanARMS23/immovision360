/**
 * ImmoVision — Seed de données de démonstration
 * Schéma: public · marketplace · pe · ai · tours
 * Modèles Ollama: qwen2.5:7b (génération) · llama3.2:3b (intent) · nomic-embed-text (embeddings)
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding ImmoVision database...');

  const hash = await bcrypt.hash('Password123!', 10);

  // ── USERS ──────────────────────────────────────────────────────────────────

  const admin = await prisma.user.upsert({
    where: { email: 'admin@immovision.io' },
    update: {},
    create: { email: 'admin@immovision.io', passwordHash: hash, fullName: 'Admin ImmoVision', role: 'ADMIN', kycStatus: 'VERIFIED', isVerified: true },
  });

  const agent1 = await prisma.user.upsert({
    where: { email: 'sophie.martin@prestige-immo.fr' },
    update: {},
    create: {
      email: 'sophie.martin@prestige-immo.fr', passwordHash: hash, fullName: 'Sophie Martin',
      role: 'AGENT', kycStatus: 'VERIFIED', isVerified: true, phone: '+33612345678',
      agentProfile: {
        create: {
          agencyName: 'Prestige Immobilier Paris', licenseNumber: 'CPI 7501 2019 000 041 234',
          bio: 'Spécialiste de l\'immobilier de prestige parisien depuis 12 ans. Expert 6e, 7e, 8e.',
          specializations: ['Appartements de standing', 'Hôtels particuliers'],
          zones: ['Paris 6', 'Paris 7', 'Paris 8', 'Paris 16'],
          rating: 4.9, reviewCount: 87, listingCount: 24, salesCount: 63, avgResponseMinutes: 45, isVerifiedPro: true,
        },
      },
    },
  });

  const agent2 = await prisma.user.upsert({
    where: { email: 'thomas.dubois@c21-bordeaux.fr' },
    update: {},
    create: {
      email: 'thomas.dubois@c21-bordeaux.fr', passwordHash: hash, fullName: 'Thomas Dubois',
      role: 'AGENT', kycStatus: 'VERIFIED', isVerified: true,
      agentProfile: {
        create: {
          agencyName: 'Century 21 Bordeaux Lac', licenseNumber: 'CPI 3301 2020 000 052 789',
          bio: 'Conseiller immobilier à Bordeaux Métropole. Spécialiste maisons familiales et investissement.',
          specializations: ['Maisons familiales', 'Investissement locatif'],
          zones: ['Bordeaux', 'Mérignac', 'Pessac'],
          rating: 4.7, reviewCount: 43, listingCount: 15, salesCount: 38, avgResponseMinutes: 120, isVerifiedPro: true,
        },
      },
    },
  });

  const buyer1 = await prisma.user.upsert({
    where: { email: 'jean.leclerc@gmail.com' },
    update: {},
    create: { email: 'jean.leclerc@gmail.com', passwordHash: hash, fullName: 'Jean Leclerc', role: 'BUYER', isVerified: true },
  });

  const investor1 = await prisma.user.upsert({
    where: { email: 'pierre.fontaine@overlord.fund' },
    update: {},
    create: { email: 'pierre.fontaine@overlord.fund', passwordHash: hash, fullName: 'Pierre Fontaine', role: 'PE_INVESTOR', kycStatus: 'VERIFIED', isVerified: true },
  });

  const promoter1 = await prisma.user.upsert({
    where: { email: 'contact@nexus-promotion.fr' },
    update: {},
    create: { email: 'contact@nexus-promotion.fr', passwordHash: hash, fullName: 'Nexus Promotion', role: 'PROMOTER', kycStatus: 'VERIFIED', isVerified: true },
  });

  console.log('✅ Users');

  // ── SUBSCRIPTIONS ──────────────────────────────────────────────────────────

  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());

  await prisma.subscription.upsert({
    where: { stripeSubId: 'sub_test_sophie_pro' },
    update: {},
    create: { userId: agent1.id, plan: 'PRO', status: 'ACTIVE', stripeSubId: 'sub_test_sophie_pro', stripeCustomerId: 'cus_test_sophie', currentPeriodStart: now, currentPeriodEnd: nextMonth },
  });

  await prisma.subscription.upsert({
    where: { stripeSubId: 'sub_test_thomas_starter' },
    update: {},
    create: { userId: agent2.id, plan: 'STARTER', status: 'ACTIVE', stripeSubId: 'sub_test_thomas_starter', stripeCustomerId: 'cus_test_thomas', currentPeriodStart: now, currentPeriodEnd: nextMonth },
  });

  console.log('✅ Subscriptions');

  // ── LISTINGS ───────────────────────────────────────────────────────────────

  const L1_ID = '11111111-0000-0000-0000-000000000001';
  const L2_ID = '11111111-0000-0000-0000-000000000002';
  const L3_ID = '11111111-0000-0000-0000-000000000003';
  const L4_ID = '11111111-0000-0000-0000-000000000004';
  const L5_ID = '11111111-0000-0000-0000-000000000005';
  const L6_ID = '11111111-0000-0000-0000-000000000006';

  const listingBase = [
    {
      id: L1_ID, ownerId: agent1.id, city: 'Paris', district: '8e arrondissement', address: '42 avenue Montaigne', country: 'FR',
      title: 'Appartement haussmannien — Triangle d\'Or', dpe: 'C' as const, type: 'SALE' as const, status: 'ACTIVE' as const,
      price: 1250000, surfaceM2: 100, rooms: 4, bedrooms: 2, bathrooms: 2, floor: 3, totalFloors: 6,
      lat: 48.8673, lng: 2.3044, aiScore: 9.2, priceEstimate: 1190000, yearBuilt: 1890, yearRenovated: 2022,
      features: { elevator: true, parking: 1, cellar: true, heatingType: 'central', exposition: 'Sud-Ouest', guardian: true },
      images: ['https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800'], badge: 'Coup de cœur', viewCount: 634, saveCount: 51,
    },
    {
      id: L2_ID, ownerId: agent1.id, city: 'Lyon', district: 'Confluence', address: '12 cours Charlemagne', country: 'FR',
      title: 'Loft industriel réhabilité — Confluence', dpe: 'B' as const, type: 'SALE' as const, status: 'ACTIVE' as const,
      price: 680000, surfaceM2: 90, rooms: 3, bedrooms: 1, bathrooms: 2, floor: 2, totalFloors: 4,
      lat: 45.7434, lng: 4.8148, aiScore: 8.7, priceEstimate: 665000, yearBuilt: 1920, yearRenovated: 2021,
      features: { elevator: false, parking: 1, cellar: false, balcony: true, heatingType: 'plancher_chauffant' },
      images: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800'], badge: 'Rare', viewCount: 412, saveCount: 33,
    },
    {
      id: L3_ID, ownerId: agent1.id, city: 'Cannes', district: 'Super Cannes', address: '15 chemin des Collines', country: 'FR',
      title: 'Villa contemporaine vue mer 180° — Super Cannes', dpe: 'A' as const, type: 'SALE' as const, status: 'ACTIVE' as const,
      price: 3200000, surfaceM2: 270, rooms: 7, bedrooms: 4, bathrooms: 4, floor: 0,
      lat: 43.5528, lng: 7.0174, aiScore: 9.8, priceEstimate: 3380000, yearBuilt: 2019,
      features: { elevator: false, parking: 2, pool: true, terrace: true, garden: true, domotique: true, heatingType: 'pompe_a_chaleur', exposition: 'Sud' },
      images: ['https://images.unsplash.com/photo-1613977257363-707ba9348227?w=800'], badge: 'Prestige', viewCount: 891, saveCount: 74,
    },
    {
      id: L4_ID, ownerId: agent2.id, city: 'Bordeaux', district: 'Saint-Pierre', address: '8 rue du Palais Gallien', country: 'FR',
      title: 'Studio rénové — Cœur historique Bordeaux', dpe: 'D' as const, type: 'RENT' as const, status: 'ACTIVE' as const,
      price: 1500, surfaceM2: 30, rooms: 1, bedrooms: 1, bathrooms: 1, floor: 2, totalFloors: 5,
      lat: 44.8378, lng: -0.5792, aiScore: 7.3, yearBuilt: 1960, yearRenovated: 2023,
      features: { elevator: false, parking: 0, heatingType: 'electrique' },
      images: ['https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800'], viewCount: 198, saveCount: 12,
    },
    {
      id: L5_ID, ownerId: agent2.id, city: 'Aix-en-Provence', district: 'Mazargues', address: '5 chemin de la Pioline', country: 'FR',
      title: 'Maison de maître avec jardin — Aix-en-Provence', dpe: 'E' as const, type: 'SALE' as const, status: 'UNDER_OFFER' as const,
      price: 1850000, surfaceM2: 220, rooms: 8, bedrooms: 5, bathrooms: 3, floor: 0,
      lat: 43.5297, lng: 5.4474, aiScore: 8.1, yearBuilt: 1910, yearRenovated: 2018,
      features: { elevator: false, parking: 3, pool: true, garden: true, heatingType: 'gaz' },
      images: ['https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800'], badge: 'Exclusivité', viewCount: 347, saveCount: 29,
    },
    {
      id: L6_ID, ownerId: agent1.id, city: 'Nice', district: 'Promenade des Anglais', address: '1 Promenade des Anglais', country: 'FR',
      title: 'Penthouse vue Baie des Anges 360° — Nice', dpe: 'B' as const, type: 'SALE' as const, status: 'ACTIVE' as const,
      price: 4500000, surfaceM2: 200, rooms: 6, bedrooms: 3, bathrooms: 3, floor: 12, totalFloors: 12,
      lat: 43.6961, lng: 7.2658, aiScore: 9.5, priceEstimate: 4750000, yearBuilt: 2015,
      features: { elevator: true, parking: 2, terrace: true, pool: false, heatingType: 'climatisation_reversible' },
      images: ['https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800'], badge: 'Rare', viewCount: 1204, saveCount: 98,
    },
  ];

  for (const l of listingBase) {
    await prisma.listing.upsert({ where: { id: l.id }, update: {}, create: l as any });
  }

  console.log('✅ Listings (6)');

  // ── SAVED LISTINGS ─────────────────────────────────────────────────────────

  for (const lid of [L1_ID, L3_ID]) {
    await prisma.savedListing.upsert({ where: { userId_listingId: { userId: buyer1.id, listingId: lid } }, update: {}, create: { userId: buyer1.id, listingId: lid } });
  }
  await prisma.savedListing.upsert({ where: { userId_listingId: { userId: investor1.id, listingId: L3_ID } }, update: {}, create: { userId: investor1.id, listingId: L3_ID } });

  // ── CONTACT REQUESTS ───────────────────────────────────────────────────────

  await prisma.contactRequest.createMany({
    skipDuplicates: true,
    data: [
      { listingId: L1_ID, userId: buyer1.id, name: 'Jean Leclerc', email: 'jean.leclerc@gmail.com', phone: '+33654321987', message: 'Bonjour, je suis très intéressé. Seriez-vous disponible la semaine prochaine ?', status: 'CONTACTED' },
      { listingId: L3_ID, name: 'Marie Dupont', email: 'marie.dupont@yahoo.fr', phone: '+33677889900', message: 'Avez-vous des disponibilités ce weekend ?', status: 'NEW' },
    ],
  });

  console.log('✅ Contact requests');

  // ── PE: SPV + DEALS ────────────────────────────────────────────────────────

  const spv1 = await prisma.sPV.upsert({
    where: { registrationNumber: 'FR76123456789' },
    update: {},
    create: { name: 'SPV Nexus Bordeaux Confluence I', legalForm: 'SAS', registrationNumber: 'FR76123456789', jurisdiction: 'FR' },
  });

  const spv2 = await prisma.sPV.upsert({
    where: { registrationNumber: 'FR76987654321' },
    update: {},
    create: { name: 'SPV Nexus Paris 16 Prestige II', legalForm: 'SCI', registrationNumber: 'FR76987654321', jurisdiction: 'FR' },
  });

  const D1_ID = '22222222-0000-0000-0000-000000000001';
  const D2_ID = '22222222-0000-0000-0000-000000000002';
  const D3_ID = '22222222-0000-0000-0000-000000000003';

  const deal1 = await prisma.deal.upsert({
    where: { id: D1_ID },
    update: {},
    create: {
      id: D1_ID, promoterId: promoter1.id, spvId: spv1.id,
      title: 'Résidence Premium — Bordeaux Confluence',
      description: 'Programme de 48 logements neufs BBC au cœur de la Confluence bordelaise. Livraison T3 2026. Défiscalisation Pinel A+ et rendements locatifs sécurisés.',
      type: 'RESIDENTIAL', status: 'OPEN',
      targetAmount: 4200000, raisedAmount: 2940000, minTicket: 25000,
      expectedIrr: 11.5, expectedMoic: 1.72, durationMonths: 36,
      aiDealScore: 8.9, city: 'Bordeaux', lat: 44.8354, lng: -0.5711,
      images: ['https://images.unsplash.com/photo-1486325212027-8081e485255e?w=800'],
    },
  });

  const deal2 = await prisma.deal.upsert({
    where: { id: D2_ID },
    update: {},
    create: {
      id: D2_ID, promoterId: promoter1.id, spvId: spv2.id,
      title: 'Hôtel Particulier — Paris 16e Réhabilitation',
      description: 'Réhabilitation complète d\'un hôtel particulier de 1200m² en 12 appartements de prestige. Permis obtenu. Architecte MVRDV. Livraison T4 2027.',
      type: 'RESIDENTIAL', status: 'LAST_TICKETS',
      targetAmount: 8500000, raisedAmount: 7820000, minTicket: 50000,
      expectedIrr: 14.2, expectedMoic: 1.95, durationMonths: 48,
      aiDealScore: 9.3, city: 'Paris', lat: 48.8736, lng: 2.3073,
      images: ['https://images.unsplash.com/photo-1549517045-bc93de075e53?w=800'],
    },
  });

  await prisma.deal.upsert({
    where: { id: D3_ID },
    update: {},
    create: {
      id: D3_ID, promoterId: promoter1.id,
      title: 'Résidences Seniors Premium — Aix-en-Provence',
      description: 'EHPAD nouvelle génération à Aix-en-Provence. 80 logements, services intégrés, déficit foncier. Exploitant: Medlife Invest.',
      type: 'SENIOR', status: 'OPEN',
      targetAmount: 6000000, raisedAmount: 5520000, minTicket: 25000,
      expectedIrr: 9.8, expectedMoic: 1.5, durationMonths: 60,
      aiDealScore: 7.4, city: 'Aix-en-Provence', lat: 43.5297, lng: 5.4474,
      images: ['https://images.unsplash.com/photo-1582750433449-648ed127bb54?w=800'],
    },
  });

  console.log('✅ SPVs + Deals (3)');

  // ── DEAL DOCUMENTS + UPDATES ───────────────────────────────────────────────

  await prisma.dealDocument.createMany({
    skipDuplicates: true,
    data: [
      { dealId: deal1.id, name: 'Note d\'information — Bordeaux Confluence', type: 'offering_memorandum', url: 'https://storage.immovision.io/deals/d1/note.pdf', storagePath: 'deals/d1/note.pdf', isPublic: false },
      { dealId: deal2.id, name: 'Memorandum d\'Offre — Paris 16e', type: 'offering_memorandum', url: 'https://storage.immovision.io/deals/d2/memo.pdf', storagePath: 'deals/d2/memo.pdf', isPublic: false },
    ],
  });

  await prisma.dealUpdate.createMany({
    skipDuplicates: true,
    data: [
      { dealId: deal1.id, title: 'Démarrage des fondations', content: 'Les travaux de terrassement sont terminés. Les fondations démarrent la semaine prochaine.', type: 'CONSTRUCTION_UPDATE', publishedAt: new Date('2026-04-15') },
      { dealId: deal2.id, title: 'Clôture imminente — 680k€ restants', content: 'Il reste 680 000€ disponibles. Clôture dans 3 semaines.', type: 'CALL_OF_FUNDS', publishedAt: new Date('2026-06-01') },
    ],
  });

  // ── INVESTMENTS ────────────────────────────────────────────────────────────

  await prisma.investment.createMany({
    skipDuplicates: true,
    data: [
      { dealId: D1_ID, investorId: investor1.id, amount: 75000, nav: 78750, status: 'ACTIVE', signedAt: new Date('2026-01-15') },
      { dealId: D2_ID, investorId: investor1.id, amount: 100000, nav: 103200, status: 'ACTIVE', signedAt: new Date('2026-03-22') },
    ],
  });

  // ── KYC DOCUMENTS ──────────────────────────────────────────────────────────

  await prisma.kycDocument.createMany({
    skipDuplicates: true,
    data: [
      { userId: investor1.id, type: 'PASSPORT', status: 'APPROVED', fileUrl: 'https://storage.immovision.io/kyc/i1/passport.jpg', reviewedAt: new Date('2025-12-10'), expiresAt: new Date('2031-09-30') },
      { userId: investor1.id, type: 'PROOF_ADDR', status: 'APPROVED', fileUrl: 'https://storage.immovision.io/kyc/i1/domicile.pdf', reviewedAt: new Date('2025-12-10') },
    ],
  });

  // KYC révisé par un admin (feature KYC — traçabilité reviewedBy/reviewedAt).
  // Id fixe + upsert pour rester idempotent.
  await prisma.kycDocument.upsert({
    where: { id: 'dddddddd-0000-0000-0000-000000000001' },
    update: { reviewedBy: admin.id, reviewedAt: new Date('2025-12-11'), status: 'APPROVED' },
    create: {
      id: 'dddddddd-0000-0000-0000-000000000001',
      userId: investor1.id, type: 'ID_CARD', status: 'APPROVED',
      fileUrl: 'https://storage.immovision.io/kyc/i1/cni.jpg',
      reviewedBy: admin.id, reviewedAt: new Date('2025-12-11'),
      expiresAt: new Date('2030-06-30'),
    },
  });

  console.log('✅ Investments + KYC');

  // ── LEADS INLINE (B7 offre) + ESTIMATION (E1) ────────────────────────────────

  // Offre d'achat inline (B7) : un ContactRequest avec offerAmount sur un bien SALE.
  await prisma.contactRequest.upsert({
    where: { id: 'cccccccc-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: 'cccccccc-0000-0000-0000-000000000001',
      listingId: L1_ID, userId: buyer1.id,
      name: 'Jean Leclerc', email: 'jean.leclerc@gmail.com', phone: '+33654321987',
      message: 'Je formule une offre au prix légèrement négocié, financement déjà validé par ma banque.',
      offerAmount: 1180000, source: 'OFFER', status: 'NEW',
    },
  });

  // Lead d'estimation (E1 — /estimate) : aucun bien rattaché, contexte dans metadata.
  await prisma.contactRequest.upsert({
    where: { id: 'cccccccc-0000-0000-0000-000000000002' },
    update: {},
    create: {
      id: 'cccccccc-0000-0000-0000-000000000002',
      listingId: null, userId: null,
      name: 'Claire Moreau', email: 'claire.moreau@outlook.fr', phone: '+33698765432',
      message: 'Estimation en ligne — vente envisagée sous 6 mois.',
      source: 'ESTIMATE', status: 'NEW',
      metadata: {
        ville: 'Nantes', codePostal: '44000', typeBien: 'Appartement',
        surfaceM2: 78, pieces: 4, dpe: 'C',
        estimationBasse: 328000, estimationHaute: 372000, estimationMediane: 350000,
        prixM2Median: 4487,
      },
    },
  });

  console.log('✅ Leads (offre inline B7 + estimation E1)');

  // ── PORTFOLIO SNAPSHOTS (historique NAV du dashboard PE) ─────────────────────
  // investor1 : investi 175 000€ (75k Bordeaux + 100k Paris), NAV courante 181 950€
  // (78 750 + 103 200). Historique mensuel cohérent et progressif.
  const snapshots = [
    { id: 'eeeeeeee-0000-0000-0000-000000000001', totalInvested: 75000,  totalNav: 75600,  totalIrr: 3.2, performance: 0.80, createdAt: new Date('2026-02-01') },
    { id: 'eeeeeeee-0000-0000-0000-000000000002', totalInvested: 175000, totalNav: 176900, totalIrr: 5.1, performance: 1.09, createdAt: new Date('2026-04-01') },
    { id: 'eeeeeeee-0000-0000-0000-000000000003', totalInvested: 175000, totalNav: 179400, totalIrr: 6.4, performance: 2.51, createdAt: new Date('2026-05-01') },
    { id: 'eeeeeeee-0000-0000-0000-000000000004', totalInvested: 175000, totalNav: 181950, totalIrr: 7.8, performance: 3.97, createdAt: new Date('2026-06-01') },
  ];
  for (const s of snapshots) {
    await prisma.portfolioSnapshot.upsert({
      where: { id: s.id },
      update: {},
      create: { investorId: investor1.id, ...s },
    });
  }

  console.log('✅ Portfolio snapshots (4)');

  // ── VIRTUAL TOURS ──────────────────────────────────────────────────────────

  const tour1 = await prisma.virtualTour.upsert({
    where: { listingId: L1_ID },
    update: {},
    create: { listingId: L1_ID, title: 'Visite virtuelle — Triangle d\'Or Paris', type: 'PANORAMA', status: 'PUBLISHED', previewUrl: 'https://storage.immovision.io/tours/t1/preview.webp', roomCount: 5 },
  });

  const tour3 = await prisma.virtualTour.upsert({
    where: { listingId: L3_ID },
    update: {},
    create: { listingId: L3_ID, title: 'Visite virtuelle — Villa Cannes', type: 'PANORAMA', status: 'PUBLISHED', previewUrl: 'https://storage.immovision.io/tours/t3/preview.webp', roomCount: 7 },
  });

  console.log('✅ Virtual tours');

  // ── ROOMS ──────────────────────────────────────────────────────────────────

  const room1 = await prisma.room.create({ data: { tourId: tour1.id, name: 'Entrée', type: 'OTHER', orderIndex: 0, surfaceM2: 12, panoramaUrl: 'https://storage.immovision.io/tours/t1/entree.jpg', thumbnailUrl: 'https://storage.immovision.io/tours/t1/entree-thumb.jpg' } });
  const room2 = await prisma.room.create({ data: { tourId: tour1.id, name: 'Grand Salon', type: 'LIVING', orderIndex: 1, surfaceM2: 40, panoramaUrl: 'https://storage.immovision.io/tours/t1/salon.jpg', thumbnailUrl: 'https://storage.immovision.io/tours/t1/salon-thumb.jpg', description: 'Double séjour parquet point de Hongrie, vue Trocadéro' } });
  const room3 = await prisma.room.create({ data: { tourId: tour1.id, name: 'Cuisine Schmidt', type: 'KITCHEN', orderIndex: 2, surfaceM2: 16, panoramaUrl: 'https://storage.immovision.io/tours/t1/cuisine.jpg', thumbnailUrl: 'https://storage.immovision.io/tours/t1/cuisine-thumb.jpg' } });
  const room4 = await prisma.room.create({ data: { tourId: tour1.id, name: 'Suite Parentale', type: 'BEDROOM', orderIndex: 3, surfaceM2: 24, panoramaUrl: 'https://storage.immovision.io/tours/t1/chambre.jpg', thumbnailUrl: 'https://storage.immovision.io/tours/t1/chambre-thumb.jpg' } });

  await prisma.hotspot.createMany({
    data: [
      { roomId: room2.id, linkedRoomId: room3.id, type: 'PREMIUM', position: { x: 0.35, y: 0.1, z: -2.5 }, title: 'Vue dégagée', content: 'Vue Trocadéro/Tour Eiffel protégée depuis le salon — aucune construction possible.' },
      { roomId: room2.id, type: 'INFO', position: { x: -1.2, y: 0.0, z: -1.8 }, title: 'Parquet 1890', content: 'Parquet point de Hongrie en chêne massif d\'origine, restauré et huilé.' },
      { roomId: room1.id, linkedRoomId: room2.id, type: 'FAVORITE', position: { x: 0.0, y: -0.5, z: 3.0 }, title: 'Accès salon', content: 'Portes à galandage en chêne — 1,40m de large.' },
    ],
  });

  console.log('✅ Rooms + hotspots');

  // ── TOUR SESSION + AI MESSAGES ─────────────────────────────────────────────

  const session1 = await prisma.tourSession.create({
    data: {
      tourId: tour1.id, userId: buyer1.id,
      visitorProfile: { type: 'buyer', budget: 1400000, priorities: ['standing', 'vue', 'emplacement'], household: 'couple' },
      roomsVisited: [room1.id, room2.id, room3.id],
      startedAt: new Date('2026-06-25T14:30:00Z'),
      endedAt: new Date('2026-06-25T14:54:00Z'),
    },
  });

  await prisma.aIMessage.createMany({
    data: [
      { sessionId: session1.id, role: 'USER', content: 'Quelle est la surface du salon ?', intent: 'surface_query', model: 'llama3.2:3b', latencyMs: 138 },
      { sessionId: session1.id, role: 'ASSISTANT', content: 'Le grand salon fait **40m²** — un double séjour traversant avec parquet point de Hongrie d\'époque et trois fenêtres sur l\'avenue Montaigne. La hauteur sous plafond de 3,20m renforce l\'impression d\'espace.', intent: 'surface_query', model: 'qwen2.5:7b', latencyMs: 1923 },
      { sessionId: session1.id, role: 'USER', content: 'Est-ce un bon investissement ?', intent: 'investment_query', model: 'llama3.2:3b', latencyMs: 121 },
      { sessionId: session1.id, role: 'ASSISTANT', content: 'Score IA **9.2/10**. Emplacement Triangle d\'Or avec vue protégée, rénovation 2022 — aucun travaux à prévoir. Prix m² de 12 500€ cohérent avec le marché du 8e (11 800–14 000€/m² pour ce niveau de prestation). Estimation algorithmique : 1 190 000€, soit légèrement en-dessous du prix affiché — marge de négociation limitée.', intent: 'investment_query', model: 'qwen2.5:7b', latencyMs: 2241 },
    ],
  });

  // ── NOTIFICATIONS ──────────────────────────────────────────────────────────

  await prisma.notification.createMany({
    data: [
      { userId: agent1.id, type: 'NEW_LEAD', title: 'Nouveau lead — Triangle d\'Or', body: 'Jean Leclerc souhaite visiter votre bien au 42 avenue Montaigne.', data: { listingId: L1_ID } },
      { userId: investor1.id, type: 'DEAL_UPDATE', title: 'Rapport chantier — Bordeaux Confluence', body: 'Les fondations sont en cours. Consultez le rapport mensuel.', data: { dealId: D1_ID } },
    ],
  });

  console.log('✅ Tour sessions, AI messages, notifications');

  // ── IMMOVISION360 — PENTHOUSE TROCADÉRO (R3F tour avec vrais panoramas) ───

  const SUPABASE_STORAGE = 'https://cfiylxzdnakdxchfkned.supabase.co/storage/v1/object/public/panoramas';
  const L7_ID = '77777777-0000-0000-0000-000000000001';
  const TOUR360_ID = '77777777-0000-0000-0000-000000000002';
  const R_SALON_ID = '77777777-0000-0000-0000-000000000010';
  const R_CUISINE_ID = '77777777-0000-0000-0000-000000000011';
  const R_SUITE_ID = '77777777-0000-0000-0000-000000000012';
  const R_TERRASSE_ID = '77777777-0000-0000-0000-000000000013';
  const R_LOBBY_ID = '77777777-0000-0000-0000-000000000014';

  await prisma.listing.upsert({
    where: { id: L7_ID },
    update: {},
    create: {
      id: L7_ID, ownerId: agent1.id,
      city: 'Paris', district: '16e arrondissement', address: '15 Avenue du Président Wilson', country: 'FR',
      title: 'Penthouse Trocadéro · Vue Tour Eiffel 360°',
      dpe: 'B', type: 'SALE', status: 'ACTIVE',
      price: 6200000, surfaceM2: 280, rooms: 6, bedrooms: 2, bathrooms: 3, floor: 8, totalFloors: 8,
      lat: 48.8602, lng: 2.2877, aiScore: 9.4, priceEstimate: 6450000, yearBuilt: 2018,
      features: {
        parking: 2, cave: 1, gardien: true, ascenseur: true, terrasse: true,
        hauteurSousPlafond: 3.8, chauffage: 'climatisation réversible Daikin',
        exposition: 'Sud-Ouest', securite: 'biométrique + gardiennage 24h',
        prestations: ['Cuisine Bulthaup', 'Marbre Carrare', 'Domotique Crestron', 'Spa privatif'],
      },
      images: [
        `${SUPABASE_STORAGE}/salon.jpg`,
        `${SUPABASE_STORAGE}/terrasse.jpg`,
        `${SUPABASE_STORAGE}/suite.jpg`,
      ],
      badge: 'Prestige',
      viewCount: 2147,
      saveCount: 183,
    },
  });

  await prisma.virtualTour.upsert({
    where: { id: TOUR360_ID },
    update: {},
    create: {
      id: TOUR360_ID, listingId: L7_ID,
      title: 'Visite guidée IA — Penthouse Trocadéro',
      type: 'R3F', status: 'PUBLISHED',
      previewUrl: `${SUPABASE_STORAGE}/salon.jpg`,
      roomCount: 5,
    },
  });

  for (const [id, name, type, order, surface, pano, desc] of [
    [R_SALON_ID,    'Grand Salon',            'LIVING',  0, 85,  'salon',    'Double hauteur 3,8m · Parquet chêne massif · Cheminée marbre · Vue Tour Eiffel protégée'],
    [R_CUISINE_ID,  'Cuisine Ouverte',        'KITCHEN', 1, 45,  'cuisine',  'Plan de travail marbre Carrare 4m · Bulthaup B3 · Gaggenau intégral · Cave à vin 200 cols'],
    [R_SUITE_ID,    'Suite Principale',       'BEDROOM', 2, 65,  'suite',    'Dressing Hermès 18m² · Salle de bain marbre onyx · Baignoire îlot · Vue Seine'],
    [R_TERRASSE_ID, 'Terrasse Panoramique',   'TERRACE', 3, 80,  'terrasse', 'Terrasse 80m² plein Sud · Pergola bioclimatique · Spa 6 places · Vue Tour Eiffel 900m'],
    [R_LOBBY_ID,    "Hall d'Entrée Privatif", 'OTHER',   4, 30,  'lobby',    'Double porte blindée · Biométrie Morpho · Vidéophone 4K · Vestiaire 8m²'],
  ] as const) {
    await prisma.room.upsert({
      where: { id },
      update: {},
      create: {
        id, tourId: TOUR360_ID, name,
        type: type as any,
        orderIndex: order,
        surfaceM2: surface,
        panoramaUrl: `${SUPABASE_STORAGE}/${pano}.jpg`,
        thumbnailUrl: `${SUPABASE_STORAGE}/${pano}.jpg`,
        description: desc,
      },
    });
  }

  console.log('✅ ImmoVision360 listing + tour + 5 rooms');

  // Nettoyer les anciens hotspots pour éviter les doublons
  await prisma.hotspot.deleteMany({ where: { roomId: { in: [R_SALON_ID, R_CUISINE_ID, R_SUITE_ID, R_TERRASSE_ID, R_LOBBY_ID] } } });

  await prisma.hotspot.createMany({
    data: [
      // SALON — 3 hotspots
      { roomId: R_SALON_ID, type: 'VIEW',    position: { lon: -35, lat: 8 },  title: 'Vue Tour Eiffel · 900 m',         content: 'Vue protégée sur la Tour Eiffel et le Trocadéro. Aucune construction possible — servitude de vue garantie par acte notarié.' },
      { roomId: R_SALON_ID, type: 'INFO',    position: { lon: 25,  lat: 4 },  title: 'Salon 85 m² · Double hauteur',    content: 'Hauteur sous plafond 3,8m, parquet chêne massif point de Hongrie, cheminée marbre de Carrare, système domotique Crestron.' },
      { roomId: R_SALON_ID, type: 'VIEW',    position: { lon: 118, lat: -14}, title: 'Cuisine Ouverte →',               content: 'Accéder à la cuisine', linkedRoomId: R_CUISINE_ID },
      // CUISINE — 2 hotspots
      { roomId: R_CUISINE_ID, type: 'PREMIUM', position: { lon: -10, lat: 8 }, title: 'Bulthaup B3 · Gaggenau',          content: 'Plan de travail marbre de Carrare 4m linéaires, équipements Gaggenau intégraux, cave à vin 200 cols température régulée, îlot central 6 places.' },
      { roomId: R_CUISINE_ID, type: 'VIEW',    position: { lon: 118, lat: -14}, title: 'Suite Principale →',              content: 'Accéder à la suite principale', linkedRoomId: R_SUITE_ID },
      // SUITE — 2 hotspots
      { roomId: R_SUITE_ID, type: 'PREMIUM', position: { lon: 50, lat: 5 },   title: 'Suite 65 m² · Spa privatif',      content: 'Dressing intégré 18m² avec dressing Hermès sur mesure. Salle de bain marbre onyx, baignoire îlot Jacob Delafon, douche à l\'italienne 2×2m, vue Seine.' },
      { roomId: R_SUITE_ID, type: 'VIEW',    position: { lon: 118, lat: -14 }, title: 'Terrasse Panoramique →',          content: 'Accéder à la terrasse', linkedRoomId: R_TERRASSE_ID },
      // TERRASSE — 2 hotspots
      { roomId: R_TERRASSE_ID, type: 'VIEW', position: { lon: 0, lat: 12 },   title: 'Panorama 360° · Paris 16e',       content: 'Vue imprenable sur la Tour Eiffel à 900m, le Trocadéro, la Seine et les toits du 16e. Pergola bioclimatique, spa 6 places, jardinage en pleine terre.' },
      { roomId: R_TERRASSE_ID, type: 'VIEW', position: { lon: 118, lat: -14 }, title: "Hall d'Entrée →",                 content: "Accéder au hall d'entrée", linkedRoomId: R_LOBBY_ID },
      // LOBBY — 2 hotspots
      { roomId: R_LOBBY_ID, type: 'INFO',    position: { lon: 0, lat: 5 },    title: 'Sécurité biométrique · 24h/7j',  content: 'Double porte blindée A2P3, reconnaissance faciale Morpho, vidéophone 4K, gardiennage 24h/7j en loge, parking privatif 2 places avec borne électrique.' },
      { roomId: R_LOBBY_ID, type: 'VIEW',    position: { lon: 118, lat: -14 }, title: 'Grand Salon →',                  content: 'Accéder au grand salon', linkedRoomId: R_SALON_ID },
    ],
  });

  console.log('✅ ImmoVision360 hotspots (11)');

  const usersCount = await prisma.user.count();
  const listingsCount = await prisma.listing.count();

  console.log('\n🎉 Seed terminé avec succès !');
  console.log(`   Users    : ${usersCount} (admin · 2 agents · buyer · investor · promoter)`);
  console.log(`   Listings : ${listingsCount} (Paris · Lyon · Cannes · Bordeaux · Aix · Nice · Trocadéro)`);
  console.log('   Deals    : 3 PE (Bordeaux + Paris + Aix)');
  console.log('   Tours    : 3 (dont ImmoVision360 R3F avec panoramas Supabase)');
  console.log(`   Listing 360 ID : ${L7_ID}`);
  console.log('\n🔑 Credentials (tous) : <email> / Password123!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
