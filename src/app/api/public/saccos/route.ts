import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const saccos = await prisma.sacco.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ saccos }, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch public SACCO list:", error);
    return NextResponse.json(
      { error: "Unable to load active SACCO organizations." },
      { status: 500 }
    );
  }
}
