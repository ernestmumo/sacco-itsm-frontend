import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    let history = await (prisma as any).dividendHistory.findMany({
      orderBy: { financialYear: "asc" }
    });

    // Seed the database automatically if this is the first time running (for the demo)
    if (history.length === 0) {
      await (prisma as any).dividendHistory.createMany({
        data: [
          { financialYear: 2023, shareCapitalRate: 0.10, depositInterestRate: 0.07 },
          { financialYear: 2024, shareCapitalRate: 0.12, depositInterestRate: 0.08 },
          { financialYear: 2025, shareCapitalRate: 0.115, depositInterestRate: 0.082 },
        ]
      });
      history = await (prisma as any).dividendHistory.findMany({
        orderBy: { financialYear: "asc" }
      });
    }

    return NextResponse.json({ history });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
