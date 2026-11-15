import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

export async function POST(request: Request) {
  try {
    const { name, email, password, phoneNumber } = await request.json();

    if (!name || !email || !password || !phoneNumber) {
      return NextResponse.json({ error: "Name, email, password and phone number are required" }, { status: 400 });
    }

    if (!phoneNumber.startsWith("+254") || phoneNumber.length !== 13) {
      return NextResponse.json({ error: "Phone number must start with +254 and be 13 characters long" }, { status: 400 });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return NextResponse.json({ error: "User already exists with this email" }, { status: 409 });
    }

    // Hash the password with bcrypt
    const hashedPassword = await bcrypt.hash(password, 10);

    // Creating the user in the DB as a MEMBER and provisioning their wallet
    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        phoneNumber,
        role: "MEMBER",
        memberWallet: {
          create: {}
        }
      }
    });

    // Don't return the hashed password in the response
    return NextResponse.json(
      { 
        success: true, 
        user: { 
          id: newUser.id, 
          name: newUser.name, 
          email: newUser.email, 
          role: newUser.role 
        } 
      }, 
      { status: 201 }
    );
  } catch (error) {
    console.error("Signup error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
