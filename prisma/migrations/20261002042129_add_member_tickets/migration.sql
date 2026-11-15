-- CreateEnum
CREATE TYPE "TicketSource" AS ENUM ('SYSTEM', 'VENDOR', 'MEMBER_APP');

-- AlterEnum
ALTER TYPE "TicketSeverity" ADD VALUE 'HIGH';

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "category" TEXT,
ADD COLUMN     "memberId" TEXT,
ADD COLUMN     "source" "TicketSource" NOT NULL DEFAULT 'SYSTEM',
ALTER COLUMN "vendorId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
