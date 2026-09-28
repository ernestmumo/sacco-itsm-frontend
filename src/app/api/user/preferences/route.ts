import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    
    // In a real app with NextAuth, you would extract the user ID from the session:
    // const session = await getServerSession();
    // const userId = session.user.id;
    
    // For this MVP, we will hardcode the update to "Alice Admin"
    // Fetch Alice's ID first:
    const adminUser = await prisma.user.findFirst({
      where: { name: "Alice Admin" }
    });

    if (!adminUser) {
      return NextResponse.json({ error: "Admin user not found in database." }, { status: 404 });
    }

    // Update the database with the payload sent from the frontend
    const updatedUser = await prisma.user.update({
      where: { id: adminUser.id },
      data: {
        alertInAppCritical: body.alertInAppCritical,
        alertEmailCritical: body.alertEmailCritical,
        alertInAppHigh: body.alertInAppHigh,
        alertEmailHigh: body.alertEmailHigh,
        alertInAppMedium: body.alertInAppMedium,
        alertEmailMedium: body.alertEmailMedium,
        alertInAppLow: body.alertInAppLow,
        alertEmailLow: body.alertEmailLow,
      }
    });

    return NextResponse.json({ 
      success: true, 
      message: "Preferences saved successfully",
      user: updatedUser 
    });
    
  } catch (error) {
    console.error("Failed to save user preferences:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function GET() {
  // A helper route to fetch Alice's current preferences on page load
  try {
    const adminUser = await prisma.user.findFirst({
      where: { name: "Alice Admin" }
    });

    if (!adminUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(adminUser);
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
