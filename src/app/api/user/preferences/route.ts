import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

const PREFERENCE_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  saccoId: true,
  alertInAppCritical: true,
  alertEmailCritical: true,
  alertInAppHigh: true,
  alertEmailHigh: true,
  alertInAppMedium: true,
  alertEmailMedium: true,
  alertInAppLow: true,
  alertEmailLow: true,
} as const;

export async function PATCH(req: NextRequest) {
  try {
    const tenant = await getTenantContext("ADMIN");
    const body = (await req.json()) as Record<string, unknown>;

    const data: Record<string, boolean> = {};
    const allowedFields = [
      "alertInAppCritical",
      "alertEmailCritical",
      "alertInAppHigh",
      "alertEmailHigh",
      "alertInAppMedium",
      "alertEmailMedium",
      "alertInAppLow",
      "alertEmailLow",
    ] as const;

    for (const field of allowedFields) {
      if (typeof body[field] === "boolean") {
        data[field] = body[field];
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: tenant.userId },
      data,
      select: PREFERENCE_SELECT,
    });

    return NextResponse.json({
      success: true,
      message: "Preferences saved successfully",
      user: updatedUser,
    });
  } catch (error) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("Failed to save user preferences:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const tenant = await getTenantContext("ADMIN");
    const adminUser = await prisma.user.findUnique({
      where: { id: tenant.userId },
      select: PREFERENCE_SELECT,
    });

    if (!adminUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(adminUser);
  } catch (error) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
