import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { adminAuthOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const developers = await prisma.user.findMany({
      where: { role: "DEVELOPER" },
      select: {
        id: true,
        name: true,
        email: true
      },
      orderBy: { name: "asc" }
    });

    return NextResponse.json(developers);
  } catch (error: any) {
    console.error("GET Admin Developers Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(adminAuthOptions);
    if (!session?.user?.id || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { name, email, password } = body;

    if (!name || !email || !password) {
      return NextResponse.json({ error: "Name, email, and password are required" }, { status: 400 });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return NextResponse.json({ error: "User with this email already exists" }, { status: 400 });
    }

    // Hash the password
    const bcrypt = require("bcryptjs");
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create the developer
    const newDeveloper = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: "DEVELOPER"
      }
    });

    return NextResponse.json({
      success: true,
      developer: {
        id: newDeveloper.id,
        name: newDeveloper.name,
        email: newDeveloper.email
      }
    });
  } catch (error: any) {
    console.error("POST Admin Developers Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
