-- AlterTable
ALTER TABLE "pe"."deals" ADD COLUMN     "locationScore" DECIMAL(3,2),
ADD COLUMN     "marketRiskScore" DECIMAL(3,2),
ADD COLUMN     "promoterScore" DECIMAL(3,2),
ADD COLUMN     "valuationScore" DECIMAL(3,2);
