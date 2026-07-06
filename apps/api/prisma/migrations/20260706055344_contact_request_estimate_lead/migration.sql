-- CreateEnum
CREATE TYPE "marketplace"."LeadSource" AS ENUM ('CONTACT', 'OFFER', 'ESTIMATE');

-- AlterTable
ALTER TABLE "marketplace"."contact_requests" ADD COLUMN     "metadata" JSONB,
ADD COLUMN     "source" "marketplace"."LeadSource" NOT NULL DEFAULT 'CONTACT',
ALTER COLUMN "listingId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "contact_requests_source_idx" ON "marketplace"."contact_requests"("source");
