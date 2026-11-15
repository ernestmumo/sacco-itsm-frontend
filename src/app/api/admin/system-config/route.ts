import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const role = (session?.user as any)?.role;

    // Strict RBAC: Only Admins can view the global configuration
    if (role !== "ADMIN") {
      return NextResponse.json({ error: "Access Denied: Requires ADMIN clearance" }, { status: 403 });
    }

    // Attempt to fetch the singleton row
    let config = await (prisma as any).systemConfiguration.findUnique({
      where: { id: "global_sacco_config" }
    });

    // Lazy Initialization: If the database is brand new and the row doesn't exist, create it.
    if (!config) {
      config = await (prisma as any).systemConfiguration.create({
        data: {
          id: "global_sacco_config",
          updatedBy: "SYSTEM_INITIALIZATION",
        }
      });
    }

    // Note: In a true production environment, you might omit or mask the API keys here 
    // to prevent them from sitting in plain text in the browser's Network tab. 
    // For this dashboard, we will return them so the admin can see if they are configured.
    return NextResponse.json(config);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const role = (session?.user as any)?.role;

    // Strict RBAC: Only Admins can modify the global configuration
    if (role !== "ADMIN") {
      return NextResponse.json({ error: "Access Denied: Requires ADMIN clearance" }, { status: 403 });
    }

    const adminId = session?.user?.id || "UNKNOWN_ADMIN";
    const body = await req.json();

    // Destructure specifically to prevent injection of unallowed fields
    const {
      forceCriticalSms,
      forceCriticalEmail,
      forceHighEmail,
      apiRateLimitPerMinute,
      maintenanceMode,
      africasTalkingUsername,
      africasTalkingApiKey,
      sendGridApiKey
    } = body;

    // Perform an Upsert just in case the GET route was never called and the row doesn't exist
    const updatedConfig = await (prisma as any).systemConfiguration.upsert({
      where: { id: "global_sacco_config" },
      update: {
        forceCriticalSms,
        forceCriticalEmail,
        forceHighEmail,
        apiRateLimitPerMinute: apiRateLimitPerMinute ? Number(apiRateLimitPerMinute) : undefined,
        maintenanceMode,
        africasTalkingUsername,
        africasTalkingApiKey,
        sendGridApiKey,
        updatedBy: adminId // Automatically audit log the Admin who made the change
      },
      create: {
        id: "global_sacco_config",
        forceCriticalSms: forceCriticalSms ?? true,
        forceCriticalEmail: forceCriticalEmail ?? true,
        forceHighEmail: forceHighEmail ?? false,
        apiRateLimitPerMinute: apiRateLimitPerMinute ? Number(apiRateLimitPerMinute) : 100,
        maintenanceMode: maintenanceMode ?? false,
        africasTalkingUsername,
        africasTalkingApiKey,
        sendGridApiKey,
        updatedBy: adminId
      }
    });

    return NextResponse.json({ success: true, config: updatedConfig });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
