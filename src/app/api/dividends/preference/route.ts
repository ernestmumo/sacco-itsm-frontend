import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const { preference } = body;

    // Strict validation to prevent bad database states
    if (!["REINVEST_SHARES", "PAYOUT_MPESA", "DEPOSIT_SAVINGS"].includes(preference)) {
      return NextResponse.json({ error: "Invalid preference allocation selected" }, { status: 400 });
    }

    const updatedWallet = await (prisma as any).memberWallet.update({
      where: { userId: session.user.id },
      data: { dividendPreference: preference }
    });

    return NextResponse.json({ 
      success: true, 
      preference: updatedWallet.dividendPreference 
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
