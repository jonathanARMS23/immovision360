import { DealStatus, DealType, ListingStatus, ListingType, PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding ImmoVision database...');

  // Admin user
  const adminHash = await bcrypt.hash('Admin1234!', 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@immovision.fr' },
    update: {},
    create: {
      email: 'admin@immovision.fr',
      passwordHash: adminHash,
      fullName: 'Admin ImmoVision',
      role: UserRole.ADMIN,
      isVerified: true,
    },
  });

  // PE Investor user
  const peHash = await bcrypt.hash('Investor1234!', 12);
  const peUser = await prisma.user.upsert({
    where: { email: 'investor@immovision.fr' },
    update: {},
    create: {
      email: 'investor@immovision.fr',
      passwordHash: peHash,
      fullName: 'Jean-Pierre Moreau',
      role: UserRole.PE_INVESTOR,
      isVerified: true,
    },
  });

  console.log(`Created users: ${admin.email}, ${peUser.email}`);

  // Listings
  const listings = await Promise.all([
    prisma.listing.upsert({
      where: { id: '11111111-0000-0000-0000-000000000001' },
      update: {},
      create: {
        id: '11111111-0000-0000-0000-000000000001',
        title: 'Appartement haussmannien - Coeur du 8ème',
        description:
          'Somptueux appartement haussmannien au coeur du Triangle d\'Or. Parquet point de Hongrie, moulures d\'époque, double vitrage. Vue dégagée sur les toits de Paris.',
        price: 1250000,
        priceM2: 12500,
        city: 'Paris',
        district: '8ème arrondissement',
        surface: 100,
        rooms: 4,
        bedrooms: 2,
        bathrooms: 2,
        floor: 3,
        totalFloors: 6,
        dpe: 'C',
        aiScore: 9.2,
        lat: 48.8738,
        lng: 2.308,
        type: ListingType.SALE,
        status: ListingStatus.ACTIVE,
        badge: 'Coup de coeur',
        yearBuilt: 1890,
        yearRenovated: 2022,
        parking: 1,
        elevator: true,
        cellar: true,
        images: ['https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800'],
        agentId: admin.id,
      },
    }),
    prisma.listing.upsert({
      where: { id: '11111111-0000-0000-0000-000000000002' },
      update: {},
      create: {
        id: '11111111-0000-0000-0000-000000000002',
        title: 'Loft industriel - Confluence Lyon',
        description:
          'Magnifique loft dans un ancien entrepôt réhabilité au coeur du quartier Confluence. Verrières d\'origine, béton ciré, mezzanine.',
        price: 680000,
        priceM2: 7555,
        city: 'Lyon',
        district: 'Confluence',
        surface: 90,
        rooms: 3,
        bedrooms: 1,
        bathrooms: 2,
        floor: 2,
        totalFloors: 4,
        dpe: 'B',
        aiScore: 8.7,
        lat: 45.7434,
        lng: 4.8148,
        type: ListingType.SALE,
        status: ListingStatus.ACTIVE,
        badge: 'Rare',
        yearBuilt: 1920,
        yearRenovated: 2021,
        parking: 1,
        balcony: true,
        images: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800'],
        agentId: admin.id,
      },
    }),
    prisma.listing.upsert({
      where: { id: '11111111-0000-0000-0000-000000000003' },
      update: {},
      create: {
        id: '11111111-0000-0000-0000-000000000003',
        title: 'Villa contemporaine avec vue mer - Cannes',
        description:
          'Villa d\'architecte face à la Méditerranée. Piscine à débordement, terrasse panoramique, domotique complète. Prestations haut de gamme.',
        price: 3200000,
        priceM2: 11852,
        city: 'Cannes',
        district: 'Super Cannes',
        surface: 270,
        rooms: 7,
        bedrooms: 4,
        bathrooms: 4,
        floor: 0,
        dpe: 'A',
        aiScore: 9.8,
        lat: 43.5528,
        lng: 7.0174,
        type: ListingType.SALE,
        status: ListingStatus.ACTIVE,
        badge: 'Prestige',
        yearBuilt: 2019,
        parking: 2,
        pool: true,
        terrace: true,
        images: ['https://images.unsplash.com/photo-1613977257363-707ba9348227?w=800'],
        agentId: admin.id,
      },
    }),
    prisma.listing.upsert({
      where: { id: '11111111-0000-0000-0000-000000000004' },
      update: {},
      create: {
        id: '11111111-0000-0000-0000-000000000004',
        title: 'Studio rénové - Saint-Pierre Bordeaux',
        description:
          'Studio entièrement rénové dans le quartier animé de Saint-Pierre. Cuisine équipée, parquet chêne, lumineux.',
        price: 1500,
        priceM2: 25,
        city: 'Bordeaux',
        district: 'Saint-Pierre',
        surface: 30,
        rooms: 1,
        bedrooms: 0,
        bathrooms: 1,
        floor: 2,
        totalFloors: 5,
        dpe: 'D',
        aiScore: 7.3,
        lat: 44.8378,
        lng: -0.5792,
        type: ListingType.RENT,
        status: ListingStatus.ACTIVE,
        yearBuilt: 1960,
        yearRenovated: 2023,
        images: ['https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800'],
        agentId: admin.id,
      },
    }),
    prisma.listing.upsert({
      where: { id: '11111111-0000-0000-0000-000000000005' },
      update: {},
      create: {
        id: '11111111-0000-0000-0000-000000000005',
        title: 'Maison de maître - Mazargues Aix-en-Provence',
        description:
          'Belle maison de maître avec jardin arboré de 800m². Poutres apparentes, cheminées d\'époque, piscine. Quartier résidentiel prisé.',
        price: 1850000,
        priceM2: 8409,
        city: 'Aix-en-Provence',
        district: 'Mazargues',
        surface: 220,
        rooms: 8,
        bedrooms: 5,
        bathrooms: 3,
        floor: 0,
        dpe: 'E',
        aiScore: 8.1,
        lat: 43.5297,
        lng: 5.4474,
        type: ListingType.SALE,
        status: ListingStatus.UNDER_OFFER,
        badge: 'Exclusivité',
        yearBuilt: 1910,
        yearRenovated: 2018,
        parking: 3,
        pool: true,
        images: ['https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800'],
        agentId: admin.id,
      },
    }),
    prisma.listing.upsert({
      where: { id: '11111111-0000-0000-0000-000000000006' },
      update: {},
      create: {
        id: '11111111-0000-0000-0000-000000000006',
        title: 'Penthouse vue mer 360° - Promenade des Anglais',
        description:
          'Penthouse d\'exception au dernier étage avec terrasse panoramique de 120m². Vue imprenable sur la Baie des Anges. Finitions luxe.',
        price: 4500000,
        priceM2: 22500,
        city: 'Nice',
        district: 'Promenade des Anglais',
        surface: 200,
        rooms: 6,
        bedrooms: 3,
        bathrooms: 3,
        floor: 12,
        totalFloors: 12,
        dpe: 'B',
        aiScore: 9.5,
        lat: 43.6961,
        lng: 7.2658,
        type: ListingType.SALE,
        status: ListingStatus.ACTIVE,
        badge: 'Rare',
        yearBuilt: 2015,
        parking: 2,
        terrace: true,
        elevator: true,
        images: ['https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800'],
        agentId: admin.id,
      },
    }),
  ]);

  console.log(`Created ${listings.length} listings`);

  // Deals PE
  const deals = await Promise.all([
    prisma.deal.upsert({
      where: { id: '22222222-0000-0000-0000-000000000001' },
      update: {},
      create: {
        id: '22222222-0000-0000-0000-000000000001',
        title: 'Résidence Émeraude - Paris 16ème',
        type: DealType.RESIDENTIAL,
        description:
          'Programme résidentiel premium de 42 appartements dans le 16ème arrondissement. Livraison T4 2026. Promotion Nexus Développement, 15 ans d\'expérience.',
        irr: 12.5,
        moic: 1.8,
        duration: 36,
        minTicket: 50000,
        totalAmount: 8000000,
        raisedPct: 68,
        aiScore: 5,
        status: DealStatus.OPEN,
        promoteur: 'Nexus Développement',
        images: ['https://images.unsplash.com/photo-1486325212027-8081e485255e?w=800'],
      },
    }),
    prisma.deal.upsert({
      where: { id: '22222222-0000-0000-0000-000000000002' },
      update: {},
      create: {
        id: '22222222-0000-0000-0000-000000000002',
        title: 'Hôtel Boutique Lyon Presqu\'île',
        type: DealType.COMMERCIAL,
        description:
          'Reconversion d\'un immeuble haussmannien en hôtel boutique 4 étoiles sur la Presqu\'île lyonnaise. 28 chambres, bar lounge, spa.',
        irr: 14.2,
        moic: 2.1,
        duration: 48,
        minTicket: 100000,
        totalAmount: 12000000,
        raisedPct: 45,
        aiScore: 4,
        status: DealStatus.OPEN,
        promoteur: 'Rhône Capital Partners',
        images: ['https://images.unsplash.com/photo-1455587734955-081b22074882?w=800'],
      },
    }),
    prisma.deal.upsert({
      where: { id: '22222222-0000-0000-0000-000000000003' },
      update: {},
      create: {
        id: '22222222-0000-0000-0000-000000000003',
        title: 'Résidences Seniors Aix Premium',
        type: DealType.SENIOR,
        description:
          'EHPAD premium nouvelle génération à Aix-en-Provence. 80 logements, services intégrés, déficit foncier. Exploitant: Orpea Premium.',
        irr: 9.8,
        moic: 1.5,
        duration: 60,
        minTicket: 25000,
        totalAmount: 6000000,
        raisedPct: 92,
        aiScore: 5,
        status: DealStatus.LAST_TICKETS,
        promoteur: 'Medlife Invest',
        images: ['https://images.unsplash.com/photo-1582750433449-648ed127bb54?w=800'],
      },
    }),
  ]);

  console.log(`Created ${deals.length} deals`);

  // Sample investment for PE user
  await prisma.investment.upsert({
    where: { id: '33333333-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '33333333-0000-0000-0000-000000000001',
      userId: peUser.id,
      dealId: deals[0].id,
      amount: 150000,
      nav: 163500,
      irr: 12.5,
      status: 'Actif',
    },
  });

  console.log('Seed completed successfully!');
  console.log('---');
  console.log('Admin: admin@immovision.fr / Admin1234!');
  console.log('PE Investor: investor@immovision.fr / Investor1234!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
