-- Migration: pe_dashboard_history
-- Data-preserving conversion of pe.deal_updates.type (text) -> enum "pe"."DealUpdateType".
--
-- The enum does not exist yet in the database (init created "type" as text with a
-- text DEFAULT 'OTHER'). We create the enum WITH all values (including the new
-- CONSTRUCTION_UPDATE) so the whole conversion fits in a single transaction:
-- ALTER TYPE ... ADD VALUE cannot run inside a transaction block on PostgreSQL,
-- but CREATE TYPE with the full value list can — so no ADD VALUE is needed here.
--
-- Existing data (verified before writing this migration):
--   'fundraising'  -> 'CALL_OF_FUNDS'
--   'construction' -> 'CONSTRUCTION_UPDATE'
--   any other value -> 'OTHER' (defensive; none present at write time)

BEGIN;

-- CreateEnum
CREATE TYPE "pe"."DealUpdateType" AS ENUM (
    'CALL_OF_FUNDS',
    'DISTRIBUTION',
    'SHAREHOLDERS_MEETING',
    'CONSTRUCTION_UPDATE',
    'REPORT',
    'OTHER'
);

-- AlterTable: investments (additive, no data loss)
ALTER TABLE "pe"."investments"
    ADD COLUMN "activatedAt" TIMESTAMP(3),
    ADD COLUMN "exitedAt" TIMESTAMP(3),
    ADD COLUMN "totalDistributed" DECIMAL(15,2) NOT NULL DEFAULT 0;

-- AlterTable: deal_updates (additive columns)
ALTER TABLE "pe"."deal_updates"
    ADD COLUMN "amount" DECIMAL(15,2),
    ADD COLUMN "scheduledAt" TIMESTAMP(3);

-- Data-preserving type conversion for deal_updates.type
-- 1) Drop the old text DEFAULT so the column can be re-typed.
ALTER TABLE "pe"."deal_updates" ALTER COLUMN "type" DROP DEFAULT;

-- 2) Convert text -> enum with an explicit mapping (no silent data loss).
ALTER TABLE "pe"."deal_updates"
    ALTER COLUMN "type" TYPE "pe"."DealUpdateType"
    USING (
        CASE "type"
            WHEN 'fundraising'  THEN 'CALL_OF_FUNDS'
            WHEN 'construction' THEN 'CONSTRUCTION_UPDATE'
            WHEN 'CALL_OF_FUNDS'        THEN 'CALL_OF_FUNDS'
            WHEN 'DISTRIBUTION'         THEN 'DISTRIBUTION'
            WHEN 'SHAREHOLDERS_MEETING' THEN 'SHAREHOLDERS_MEETING'
            WHEN 'CONSTRUCTION_UPDATE'  THEN 'CONSTRUCTION_UPDATE'
            WHEN 'REPORT'               THEN 'REPORT'
            WHEN 'OTHER'                THEN 'OTHER'
            ELSE 'OTHER'
        END
    )::"pe"."DealUpdateType";

-- 3) Restore NOT NULL + enum DEFAULT to match the Prisma schema.
ALTER TABLE "pe"."deal_updates" ALTER COLUMN "type" SET NOT NULL;
ALTER TABLE "pe"."deal_updates" ALTER COLUMN "type" SET DEFAULT 'OTHER';

-- CreateTable: portfolio_snapshots
CREATE TABLE "pe"."portfolio_snapshots" (
    "id" TEXT NOT NULL,
    "investorId" TEXT NOT NULL,
    "totalNav" DECIMAL(15,2) NOT NULL,
    "totalInvested" DECIMAL(15,2) NOT NULL,
    "totalIrr" DECIMAL(5,2) NOT NULL,
    "performance" DECIMAL(5,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portfolio_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "portfolio_snapshots_investorId_createdAt_idx" ON "pe"."portfolio_snapshots"("investorId", "createdAt");

-- AddForeignKey
ALTER TABLE "pe"."portfolio_snapshots" ADD CONSTRAINT "portfolio_snapshots_investorId_fkey" FOREIGN KEY ("investorId") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;

-- ─────────────────────────────────────────────────────────────────────────────
-- ROLLBACK (manual — Prisma does not run down migrations automatically).
-- Run inside a transaction if you need to revert this migration:
--
-- BEGIN;
--
-- ALTER TABLE "pe"."portfolio_snapshots" DROP CONSTRAINT "portfolio_snapshots_investorId_fkey";
-- DROP INDEX "pe"."portfolio_snapshots_investorId_createdAt_idx";
-- DROP TABLE "pe"."portfolio_snapshots";
--
-- -- Revert deal_updates.type enum -> text, restoring original lowercase values.
-- ALTER TABLE "pe"."deal_updates" ALTER COLUMN "type" DROP DEFAULT;
-- ALTER TABLE "pe"."deal_updates"
--     ALTER COLUMN "type" TYPE TEXT
--     USING (
--         CASE "type"::text
--             WHEN 'CALL_OF_FUNDS'       THEN 'fundraising'
--             WHEN 'CONSTRUCTION_UPDATE' THEN 'construction'
--             ELSE "type"::text
--         END
--     );
-- ALTER TABLE "pe"."deal_updates" ALTER COLUMN "type" SET DEFAULT 'OTHER';
--
-- ALTER TABLE "pe"."deal_updates" DROP COLUMN "scheduledAt";
-- ALTER TABLE "pe"."deal_updates" DROP COLUMN "amount";
--
-- ALTER TABLE "pe"."investments" DROP COLUMN "totalDistributed";
-- ALTER TABLE "pe"."investments" DROP COLUMN "exitedAt";
-- ALTER TABLE "pe"."investments" DROP COLUMN "activatedAt";
--
-- DROP TYPE "pe"."DealUpdateType";
--
-- COMMIT;
-- ─────────────────────────────────────────────────────────────────────────────
