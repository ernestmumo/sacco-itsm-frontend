-- CreateEnum
CREATE TYPE "Role" AS ENUM ('MEMBER', 'ADMIN', 'DEVELOPER');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('SYSTEM_ALERT', 'ASSIGNMENT', 'ESCALATION', 'COMMENT');

-- CreateEnum
CREATE TYPE "ComplianceReportStatus" AS ENUM ('COMPLIANT', 'AUDIT_READY', 'VERIFIED_SIGNED', 'FLAGGED', 'NON_COMPLIANT');

-- CreateEnum
CREATE TYPE "LoanStatus" AS ENUM ('ACTIVE', 'CLEARED', 'DEFAULTED');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'LOAN_REPAYMENT', 'UTILITY_PAYMENT', 'AIRTIME_PURCHASE', 'P2P_TRANSFER_OUT', 'P2P_TRANSFER_IN');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "LoanApplicationStatus" AS ENUM ('PENDING', 'REVIEWING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "GuarantorStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "DividendPreference" AS ENUM ('REINVEST_SHARES', 'PAYOUT_MPESA', 'DEPOSIT_SAVINGS');

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "assigneeId" TEXT,
ADD COLUMN     "cbkReportedAt" TIMESTAMP(3),
ADD COLUMN     "containsPII" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "dpaNotifiedAt" TIMESTAMP(3),
ADD COLUMN     "escalationRequested" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isSecurityIncident" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "resolvedAt" TIMESTAMP(3),
ADD COLUMN     "slaBreachAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "WebhookLog" ADD COLUMN     "statusCode" TEXT;

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phoneNumber" TEXT,
    "role" "Role" NOT NULL DEFAULT 'MEMBER',
    "employeeId" TEXT,
    "alertInAppCritical" BOOLEAN NOT NULL DEFAULT true,
    "alertEmailCritical" BOOLEAN NOT NULL DEFAULT true,
    "alertInAppHigh" BOOLEAN NOT NULL DEFAULT true,
    "alertEmailHigh" BOOLEAN NOT NULL DEFAULT true,
    "alertInAppMedium" BOOLEAN NOT NULL DEFAULT true,
    "alertEmailMedium" BOOLEAN NOT NULL DEFAULT false,
    "alertInAppLow" BOOLEAN NOT NULL DEFAULT false,
    "alertEmailLow" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffWhitelist" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "assignedRole" "Role" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffWhitelist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketActivity" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT,
    "type" "ActivityType" NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegulatoryFramework" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "abbreviation" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegulatoryFramework_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComplianceReport" (
    "id" TEXT NOT NULL,
    "reportCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "clause" TEXT,
    "status" "ComplianceReportStatus" NOT NULL DEFAULT 'AUDIT_READY',
    "auditDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "frameworkId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComplianceReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemTelemetry" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "SystemTelemetry_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "FinancialMetric" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metricType" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "isBelowTarget" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "FinancialMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemberWallet" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "depositsBalance" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "shareCapitalBalance" DOUBLE PRECISION NOT NULL DEFAULT 1000.0,
    "withdrawableBalance" DOUBLE PRECISION NOT NULL DEFAULT 5000.0,
    "dividendPreference" "DividendPreference" NOT NULL DEFAULT 'REINVEST_SHARES',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemberWallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "principalAmount" DOUBLE PRECISION NOT NULL,
    "outstandingBalance" DOUBLE PRECISION NOT NULL,
    "nextInstallmentDate" TIMESTAMP(3),
    "nextInstallmentAmount" DOUBLE PRECISION,
    "status" "LoanStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoanAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "type" "TransactionType" NOT NULL,
    "status" "TransactionStatus" NOT NULL DEFAULT 'PENDING',
    "mpesaReceiptNumber" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "loanAccountId" TEXT,
    "metadata" JSONB,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanApplication" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestedAmount" DOUBLE PRECISION NOT NULL,
    "purpose" TEXT NOT NULL,
    "durationMonths" INTEGER NOT NULL,
    "status" "LoanApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoanApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuarantorRequest" (
    "id" TEXT NOT NULL,
    "loanApplicationId" TEXT NOT NULL,
    "guarantorId" TEXT NOT NULL,
    "guaranteedAmount" DOUBLE PRECISION NOT NULL,
    "status" "GuarantorStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuarantorRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DividendHistory" (
    "id" TEXT NOT NULL,
    "financialYear" INTEGER NOT NULL,
    "shareCapitalRate" DOUBLE PRECISION NOT NULL,
    "depositInterestRate" DOUBLE PRECISION NOT NULL,
    "declaredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DividendHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemConfiguration" (
    "id" TEXT NOT NULL DEFAULT 'global_sacco_config',
    "forceCriticalSms" BOOLEAN NOT NULL DEFAULT true,
    "forceCriticalEmail" BOOLEAN NOT NULL DEFAULT true,
    "forceHighEmail" BOOLEAN NOT NULL DEFAULT false,
    "apiRateLimitPerMinute" INTEGER NOT NULL DEFAULT 100,
    "maintenanceMode" BOOLEAN NOT NULL DEFAULT false,
    "africasTalkingUsername" TEXT,
    "africasTalkingApiKey" TEXT,
    "sendGridApiKey" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT NOT NULL,

    CONSTRAINT "SystemConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phoneNumber_key" ON "User"("phoneNumber");

-- CreateIndex
CREATE UNIQUE INDEX "User_employeeId_key" ON "User"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "StaffWhitelist_employeeId_key" ON "StaffWhitelist"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "RegulatoryFramework_abbreviation_key" ON "RegulatoryFramework"("abbreviation");

-- CreateIndex
CREATE UNIQUE INDEX "ComplianceReport_reportCode_key" ON "ComplianceReport"("reportCode");

-- CreateIndex
CREATE UNIQUE INDEX "MemberWallet_userId_key" ON "MemberWallet"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_mpesaReceiptNumber_key" ON "Transaction"("mpesaReceiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "DividendHistory_financialYear_key" ON "DividendHistory"("financialYear");

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketActivity" ADD CONSTRAINT "TicketActivity_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketActivity" ADD CONSTRAINT "TicketActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplianceReport" ADD CONSTRAINT "ComplianceReport_frameworkId_fkey" FOREIGN KEY ("frameworkId") REFERENCES "RegulatoryFramework"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemberWallet" ADD CONSTRAINT "MemberWallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanAccount" ADD CONSTRAINT "LoanAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanApplication" ADD CONSTRAINT "LoanApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuarantorRequest" ADD CONSTRAINT "GuarantorRequest_loanApplicationId_fkey" FOREIGN KEY ("loanApplicationId") REFERENCES "LoanApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuarantorRequest" ADD CONSTRAINT "GuarantorRequest_guarantorId_fkey" FOREIGN KEY ("guarantorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
