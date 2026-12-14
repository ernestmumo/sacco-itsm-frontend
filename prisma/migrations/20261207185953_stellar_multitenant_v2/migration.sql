-- AlterEnum
ALTER TYPE "DividendPreference" ADD VALUE 'PAYOUT_STELLAR';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TransactionType" ADD VALUE 'LOAN_DISBURSEMENT';
ALTER TYPE "TransactionType" ADD VALUE 'SHARE_PURCHASE';
ALTER TYPE "TransactionType" ADD VALUE 'REFUND';

-- DropIndex
DROP INDEX "ComplianceReport_reportCode_key";

-- DropIndex
DROP INDEX "DividendHistory_financialYear_key";

-- AlterTable
ALTER TABLE "ComplianceReport" ADD COLUMN     "saccoId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "DividendHistory" ADD COLUMN     "saccoId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "FinancialMetric" ADD COLUMN     "saccoId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "MemberWallet" ADD COLUMN     "stellarAccountActive" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stellarPublicKey" TEXT;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "saccoId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "TicketActivity" ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "assetCode" TEXT NOT NULL DEFAULT 'KES',
ADD COLUMN     "feeStroops" INTEGER,
ADD COLUMN     "fromPublicKey" TEXT,
ADD COLUMN     "saccoId" TEXT NOT NULL,
ADD COLUMN     "stellarLedger" INTEGER,
ADD COLUMN     "stellarMemo" TEXT,
ADD COLUMN     "stellarTxHash" TEXT,
ADD COLUMN     "toPublicKey" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "saccoId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "WebhookLog" ADD COLUMN     "saccoId" TEXT;

-- CreateTable
CREATE TABLE "Sacco" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "stellarPublicKey" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sacco_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemWallet" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "stellarPublicKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemWallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustodialSecret" (
    "stellarPublicKey" TEXT NOT NULL,
    "secretKeyEncrypted" TEXT NOT NULL,
    "ownerType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustodialSecret_pkey" PRIMARY KEY ("stellarPublicKey")
);

-- CreateIndex
CREATE UNIQUE INDEX "Sacco_slug_key" ON "Sacco"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Sacco_stellarPublicKey_key" ON "Sacco"("stellarPublicKey");

-- CreateIndex
CREATE UNIQUE INDEX "SystemWallet_slug_key" ON "SystemWallet"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "SystemWallet_stellarPublicKey_key" ON "SystemWallet"("stellarPublicKey");

-- CreateIndex
CREATE UNIQUE INDEX "ComplianceReport_saccoId_reportCode_key" ON "ComplianceReport"("saccoId", "reportCode");

-- CreateIndex
CREATE UNIQUE INDEX "DividendHistory_saccoId_financialYear_key" ON "DividendHistory"("saccoId", "financialYear");

-- CreateIndex
CREATE INDEX "FinancialMetric_saccoId_metricType_idx" ON "FinancialMetric"("saccoId", "metricType");

-- CreateIndex
CREATE UNIQUE INDEX "MemberWallet_stellarPublicKey_key" ON "MemberWallet"("stellarPublicKey");

-- CreateIndex
CREATE INDEX "Ticket_saccoId_status_idx" ON "Ticket"("saccoId", "status");

-- CreateIndex
CREATE INDEX "Transaction_saccoId_timestamp_idx" ON "Transaction"("saccoId", "timestamp");

-- CreateIndex
CREATE INDEX "Transaction_stellarTxHash_idx" ON "Transaction"("stellarTxHash");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_stellarTxHash_type_userId_key" ON "Transaction"("stellarTxHash", "type", "userId");

-- CreateIndex
CREATE INDEX "User_saccoId_role_idx" ON "User"("saccoId", "role");

-- AddForeignKey
ALTER TABLE "WebhookLog" ADD CONSTRAINT "WebhookLog_saccoId_fkey" FOREIGN KEY ("saccoId") REFERENCES "Sacco"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_saccoId_fkey" FOREIGN KEY ("saccoId") REFERENCES "Sacco"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_saccoId_fkey" FOREIGN KEY ("saccoId") REFERENCES "Sacco"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplianceReport" ADD CONSTRAINT "ComplianceReport_saccoId_fkey" FOREIGN KEY ("saccoId") REFERENCES "Sacco"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialMetric" ADD CONSTRAINT "FinancialMetric_saccoId_fkey" FOREIGN KEY ("saccoId") REFERENCES "Sacco"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_saccoId_fkey" FOREIGN KEY ("saccoId") REFERENCES "Sacco"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DividendHistory" ADD CONSTRAINT "DividendHistory_saccoId_fkey" FOREIGN KEY ("saccoId") REFERENCES "Sacco"("id") ON DELETE CASCADE ON UPDATE CASCADE;

