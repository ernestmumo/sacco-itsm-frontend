import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { memberAuthOptions } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(memberAuthOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { identifier } = await req.json();

    if (!identifier) {
      return NextResponse.json({ error: "Identifier is required" }, { status: 400 });
    }

    // Secure Lookup: Find the user by their email.
    // We only select safe, non-sensitive fields to return to the frontend.
    const recipient = await (prisma as any).user.findUnique({
      where: { email: identifier },
      select: { id: true, name: true, email: true }
    });

    if (!recipient) {
      return NextResponse.json({ error: "Recipient not found in the SACCO registry" }, { status: 404 });
    }

    // Business Logic: Prevent sending money to yourself
    if (recipient.id === session.user.id) {
      return NextResponse.json({ error: "You cannot transfer funds to yourself" }, { status: 400 });
    }

    return NextResponse.json({
      id: recipient.id,
      name: recipient.name,
      email: recipient.email
    });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
