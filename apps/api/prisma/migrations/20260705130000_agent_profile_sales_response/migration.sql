-- AlterTable
ALTER TABLE "agent_profiles" ADD COLUMN     "salesCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "avgResponseMinutes" INTEGER;
