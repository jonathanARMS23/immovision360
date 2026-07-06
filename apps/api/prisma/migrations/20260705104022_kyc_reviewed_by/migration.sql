-- AlterTable
ALTER TABLE "pe"."kyc_documents" ADD COLUMN     "reviewedBy" TEXT;

-- CreateIndex
CREATE INDEX "kyc_documents_reviewedBy_idx" ON "pe"."kyc_documents"("reviewedBy");

-- AddForeignKey
ALTER TABLE "pe"."kyc_documents" ADD CONSTRAINT "kyc_documents_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
