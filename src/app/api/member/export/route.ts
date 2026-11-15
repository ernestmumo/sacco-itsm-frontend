import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // We simulate a slightly heavy database compilation process
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // 1. Fetch User Profile
    const profile = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      }
    });

    // 2. Fetch Wallet Data
    const wallet = await (prisma as any).memberWallet.findUnique({
      where: { userId },
    });

    // 3. Fetch Transaction History
    const transactions = await (prisma as any).transaction.findMany({
      where: { userId },
      orderBy: { timestamp: 'desc' }
    });

    // 4. Fetch Active & Closed Loan Accounts
    const loans = await (prisma as any).loanAccount.findMany({
      where: { userId },
    });

    // 5. Fetch Guarantor Requests (Where member acted as a guarantor)
    const guarantorActivities = await (prisma as any).guarantorRequest.findMany({
      where: { guarantorId: userId },
      include: {
        loanApplication: {
          select: { requestedAmount: true, purpose: true, status: true }
        }
      }
    });

    // 6. Compile the grand payload compliant with DPA 2019
    const dataPayload = {
      complianceMeta: {
        generatedAt: new Date().toISOString(),
        actReference: "Kenya Data Protection Act (2019) - Data Portability Request",
        dataSubjectId: userId,
      },
      personalInformation: profile,
      financialData: {
        walletBalance: wallet,
        transactionLedger: transactions,
        loanHistory: loans,
        guarantorCommitments: guarantorActivities,
      }
    };

    // Return as a downloadable JSON blob
    return new NextResponse(JSON.stringify(dataPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="sacco_data_export.json"`,
      },
    });

  } catch (error: any) {
    console.error(`DPA Data Export Error:`, error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
