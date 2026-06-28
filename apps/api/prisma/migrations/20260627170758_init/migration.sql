-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "ai";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "marketplace";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "pe";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "tours";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('BUYER', 'SELLER', 'AGENT', 'PROMOTER', 'PE_INVESTOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('NONE', 'PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SubPlan" AS ENUM ('STARTER', 'PRO', 'BUSINESS', 'PROMOTEUR');

-- CreateEnum
CREATE TYPE "SubStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED');

-- CreateEnum
CREATE TYPE "marketplace"."ListingType" AS ENUM ('SALE', 'RENT');

-- CreateEnum
CREATE TYPE "marketplace"."ListingStatus" AS ENUM ('DRAFT', 'ACTIVE', 'UNDER_OFFER', 'SOLD', 'RENTED');

-- CreateEnum
CREATE TYPE "marketplace"."DpeRating" AS ENUM ('A', 'B', 'C', 'D', 'E', 'F', 'G');

-- CreateEnum
CREATE TYPE "marketplace"."LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'CONVERTED', 'CLOSED');

-- CreateEnum
CREATE TYPE "marketplace"."NotifType" AS ENUM ('NEW_LEAD', 'MESSAGE', 'DEAL_UPDATE', 'PRICE_CHANGE', 'KYC_UPDATE', 'SYSTEM');

-- CreateEnum
CREATE TYPE "pe"."DealType" AS ENUM ('RESIDENTIAL', 'COMMERCIAL', 'MIXED', 'SENIOR', 'LOGISTICS');

-- CreateEnum
CREATE TYPE "pe"."DealStatus" AS ENUM ('DRAFT', 'OPEN', 'LAST_TICKETS', 'FUNDED', 'CLOSED', 'EXITED');

-- CreateEnum
CREATE TYPE "pe"."InvestStatus" AS ENUM ('PENDING', 'ACTIVE', 'EXITED', 'DEFAULTED');

-- CreateEnum
CREATE TYPE "pe"."KycDocType" AS ENUM ('ID_CARD', 'PASSPORT', 'PROOF_ADDR', 'BANK_STMT');

-- CreateEnum
CREATE TYPE "pe"."KycDocStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "tours"."TourType" AS ENUM ('PANORAMA', 'MATTERPORT', 'R3F', 'WEBXR');

-- CreateEnum
CREATE TYPE "tours"."TourStatus" AS ENUM ('DRAFT', 'PROCESSING', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "tours"."HotspotType" AS ENUM ('PREMIUM', 'VIEW', 'INFO', 'DEFECT', 'MEASURE', 'FAVORITE');

-- CreateEnum
CREATE TYPE "tours"."RoomType" AS ENUM ('LIVING', 'BEDROOM', 'KITCHEN', 'BATHROOM', 'DINING', 'OFFICE', 'GARDEN', 'TERRACE', 'GARAGE', 'CELLAR', 'OTHER');

-- CreateEnum
CREATE TYPE "tours"."MsgRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "fullName" TEXT,
    "avatarUrl" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'BUYER',
    "kycStatus" "KycStatus" NOT NULL DEFAULT 'NONE',
    "phone" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'fr',
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "lastSignInAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agencyName" TEXT,
    "licenseNumber" TEXT,
    "bio" TEXT,
    "specializations" TEXT[],
    "zones" TEXT[],
    "rating" DECIMAL(3,2),
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "listingCount" INTEGER NOT NULL DEFAULT 0,
    "isVerifiedPro" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "plan" "SubPlan" NOT NULL,
    "status" "SubStatus" NOT NULL DEFAULT 'TRIALING',
    "stripeSubId" TEXT,
    "stripeCustomerId" TEXT,
    "currentPeriodStart" TIMESTAMP(3) NOT NULL,
    "currentPeriodEnd" TIMESTAMP(3) NOT NULL,
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace"."listings" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(15,2) NOT NULL,
    "surfaceM2" DECIMAL(8,2) NOT NULL,
    "rooms" INTEGER NOT NULL,
    "bedrooms" INTEGER NOT NULL,
    "bathrooms" INTEGER NOT NULL DEFAULT 1,
    "floor" INTEGER,
    "totalFloors" INTEGER,
    "dpe" "marketplace"."DpeRating" NOT NULL DEFAULT 'C',
    "type" "marketplace"."ListingType" NOT NULL DEFAULT 'SALE',
    "status" "marketplace"."ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "address" TEXT,
    "city" TEXT NOT NULL,
    "district" TEXT,
    "country" TEXT NOT NULL DEFAULT 'FR',
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "aiScore" DECIMAL(3,2),
    "priceEstimate" DECIMAL(15,2),
    "yearBuilt" INTEGER,
    "yearRenovated" INTEGER,
    "features" JSONB NOT NULL DEFAULT '{}',
    "images" TEXT[],
    "badge" TEXT,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "saveCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace"."listing_photos" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "isCover" BOOLEAN NOT NULL DEFAULT false,
    "aiScore" DECIMAL(3,2),
    "width" INTEGER,
    "height" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace"."saved_listings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace"."contact_requests" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "message" TEXT,
    "status" "marketplace"."LeadStatus" NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace"."conversations" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "lastMessageAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace"."messages" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace"."notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "marketplace"."NotifType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace"."listing_views" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "userId" TEXT,
    "ipHash" TEXT,
    "referrer" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_views_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pe"."spvs" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalForm" TEXT NOT NULL,
    "registrationNumber" TEXT,
    "bankIban" TEXT,
    "jurisdiction" TEXT NOT NULL DEFAULT 'FR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "spvs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pe"."deals" (
    "id" TEXT NOT NULL,
    "promoterId" TEXT NOT NULL,
    "spvId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" "pe"."DealType" NOT NULL DEFAULT 'RESIDENTIAL',
    "status" "pe"."DealStatus" NOT NULL DEFAULT 'DRAFT',
    "targetAmount" DECIMAL(15,2) NOT NULL,
    "raisedAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "minTicket" DECIMAL(15,2) NOT NULL,
    "expectedIrr" DECIMAL(5,2) NOT NULL,
    "realizedIrr" DECIMAL(5,2),
    "expectedMoic" DECIMAL(5,2) NOT NULL,
    "durationMonths" INTEGER NOT NULL,
    "aiDealScore" DECIMAL(3,2),
    "images" TEXT[],
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "city" TEXT,
    "country" TEXT NOT NULL DEFAULT 'FR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pe"."investments" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "investorId" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "nav" DECIMAL(15,2),
    "realizedIrr" DECIMAL(5,2),
    "status" "pe"."InvestStatus" NOT NULL DEFAULT 'PENDING',
    "signedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "investments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pe"."kyc_documents" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "pe"."KycDocType" NOT NULL,
    "status" "pe"."KycDocStatus" NOT NULL DEFAULT 'PENDING',
    "fileUrl" TEXT NOT NULL,
    "onfidoCheckId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kyc_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pe"."deal_documents" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "storagePath" TEXT,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pe"."deal_updates" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'update',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai"."listing_embeddings" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "model" TEXT NOT NULL DEFAULT 'nomic-embed-text',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "listing_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai"."price_estimates" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "estimatedPrice" DECIMAL(15,2) NOT NULL,
    "confidence" DECIMAL(4,3) NOT NULL,
    "model" TEXT NOT NULL,
    "featuresUsed" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_estimates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai"."photo_analyses" (
    "id" TEXT NOT NULL,
    "photoId" TEXT NOT NULL,
    "aiScore" DECIMAL(3,2) NOT NULL,
    "tags" TEXT[],
    "defects" TEXT[],
    "description" TEXT,
    "rawResponse" JSONB,
    "model" TEXT NOT NULL DEFAULT 'moondream',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photo_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai"."search_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "query" TEXT NOT NULL,
    "intent" TEXT,
    "filtersApplied" JSONB,
    "resultsCount" INTEGER NOT NULL DEFAULT 0,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tours"."virtual_tours" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "tours"."TourType" NOT NULL DEFAULT 'PANORAMA',
    "status" "tours"."TourStatus" NOT NULL DEFAULT 'DRAFT',
    "matterportId" TEXT,
    "previewUrl" TEXT,
    "roomCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "virtual_tours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tours"."rooms" (
    "id" TEXT NOT NULL,
    "tourId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "tours"."RoomType" NOT NULL DEFAULT 'OTHER',
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "surfaceM2" DECIMAL(6,2),
    "panoramaUrl" TEXT,
    "thumbnailUrl" TEXT,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tours"."hotspots" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "linkedRoomId" TEXT,
    "type" "tours"."HotspotType" NOT NULL,
    "position" JSONB NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "mediaUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hotspots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tours"."tour_sessions" (
    "id" TEXT NOT NULL,
    "tourId" TEXT NOT NULL,
    "userId" TEXT,
    "visitorToken" TEXT NOT NULL,
    "visitorProfile" JSONB,
    "roomsVisited" TEXT[],
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "tour_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tours"."ai_messages" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "role" "tours"."MsgRole" NOT NULL,
    "content" TEXT NOT NULL,
    "intent" TEXT,
    "model" TEXT NOT NULL DEFAULT 'qwen2.5:7b',
    "latencyMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "agent_profiles_userId_key" ON "agent_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_stripeSubId_key" ON "subscriptions"("stripeSubId");

-- CreateIndex
CREATE INDEX "listings_city_idx" ON "marketplace"."listings"("city");

-- CreateIndex
CREATE INDEX "listings_status_idx" ON "marketplace"."listings"("status");

-- CreateIndex
CREATE INDEX "listings_ownerId_idx" ON "marketplace"."listings"("ownerId");

-- CreateIndex
CREATE INDEX "listing_photos_listingId_idx" ON "marketplace"."listing_photos"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX "saved_listings_userId_listingId_key" ON "marketplace"."saved_listings"("userId", "listingId");

-- CreateIndex
CREATE INDEX "contact_requests_listingId_idx" ON "marketplace"."contact_requests"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_listingId_buyerId_key" ON "marketplace"."conversations"("listingId", "buyerId");

-- CreateIndex
CREATE INDEX "messages_conversationId_idx" ON "marketplace"."messages"("conversationId");

-- CreateIndex
CREATE INDEX "notifications_userId_idx" ON "marketplace"."notifications"("userId");

-- CreateIndex
CREATE INDEX "listing_views_listingId_idx" ON "marketplace"."listing_views"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX "spvs_registrationNumber_key" ON "pe"."spvs"("registrationNumber");

-- CreateIndex
CREATE INDEX "deals_status_idx" ON "pe"."deals"("status");

-- CreateIndex
CREATE INDEX "investments_investorId_idx" ON "pe"."investments"("investorId");

-- CreateIndex
CREATE INDEX "kyc_documents_userId_idx" ON "pe"."kyc_documents"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "listing_embeddings_listingId_key" ON "ai"."listing_embeddings"("listingId");

-- CreateIndex
CREATE INDEX "price_estimates_listingId_idx" ON "ai"."price_estimates"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX "photo_analyses_photoId_key" ON "ai"."photo_analyses"("photoId");

-- CreateIndex
CREATE INDEX "search_logs_createdAt_idx" ON "ai"."search_logs"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "virtual_tours_listingId_key" ON "tours"."virtual_tours"("listingId");

-- CreateIndex
CREATE INDEX "rooms_tourId_idx" ON "tours"."rooms"("tourId");

-- CreateIndex
CREATE UNIQUE INDEX "tour_sessions_visitorToken_key" ON "tours"."tour_sessions"("visitorToken");

-- CreateIndex
CREATE INDEX "tour_sessions_tourId_idx" ON "tours"."tour_sessions"("tourId");

-- CreateIndex
CREATE INDEX "ai_messages_sessionId_idx" ON "tours"."ai_messages"("sessionId");

-- AddForeignKey
ALTER TABLE "agent_profiles" ADD CONSTRAINT "agent_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."listings" ADD CONSTRAINT "listings_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."listing_photos" ADD CONSTRAINT "listing_photos_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "marketplace"."listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."saved_listings" ADD CONSTRAINT "saved_listings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."saved_listings" ADD CONSTRAINT "saved_listings_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "marketplace"."listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."contact_requests" ADD CONSTRAINT "contact_requests_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "marketplace"."listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."contact_requests" ADD CONSTRAINT "contact_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."conversations" ADD CONSTRAINT "conversations_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."conversations" ADD CONSTRAINT "conversations_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."messages" ADD CONSTRAINT "messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "marketplace"."conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."messages" ADD CONSTRAINT "messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace"."listing_views" ADD CONSTRAINT "listing_views_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "marketplace"."listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pe"."deals" ADD CONSTRAINT "deals_spvId_fkey" FOREIGN KEY ("spvId") REFERENCES "pe"."spvs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pe"."investments" ADD CONSTRAINT "investments_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "pe"."deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pe"."investments" ADD CONSTRAINT "investments_investorId_fkey" FOREIGN KEY ("investorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pe"."kyc_documents" ADD CONSTRAINT "kyc_documents_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pe"."deal_documents" ADD CONSTRAINT "deal_documents_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "pe"."deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pe"."deal_updates" ADD CONSTRAINT "deal_updates_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "pe"."deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai"."listing_embeddings" ADD CONSTRAINT "listing_embeddings_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "marketplace"."listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai"."price_estimates" ADD CONSTRAINT "price_estimates_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "marketplace"."listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai"."photo_analyses" ADD CONSTRAINT "photo_analyses_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "marketplace"."listing_photos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai"."search_logs" ADD CONSTRAINT "search_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tours"."virtual_tours" ADD CONSTRAINT "virtual_tours_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "marketplace"."listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tours"."rooms" ADD CONSTRAINT "rooms_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "tours"."virtual_tours"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tours"."hotspots" ADD CONSTRAINT "hotspots_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "tours"."rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tours"."hotspots" ADD CONSTRAINT "hotspots_linkedRoomId_fkey" FOREIGN KEY ("linkedRoomId") REFERENCES "tours"."rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tours"."tour_sessions" ADD CONSTRAINT "tour_sessions_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "tours"."virtual_tours"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tours"."tour_sessions" ADD CONSTRAINT "tour_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tours"."ai_messages" ADD CONSTRAINT "ai_messages_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "tours"."tour_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
