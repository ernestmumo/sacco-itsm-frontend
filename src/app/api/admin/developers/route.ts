import { NextRequest, NextResponse } from "next/server";
import {
  listTenantDevelopers,
  provisionTenantDeveloper,
} from "@/lib/itsm-admin";
import { toSettlementErrorResponse } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const tenant = await getTenantContext("ADMIN");
    const developers = await listTenantDevelopers(tenant);
    return NextResponse.json(developers);
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("GET Admin Developers Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const tenant = await getTenantContext("ADMIN");
    const body = (await req.json()) as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
    };

    const developer = await provisionTenantDeveloper({
      tenant,
      name: body.name,
      email: body.email,
      password: body.password,
    });

    return NextResponse.json({
      success: true,
      developer: {
        id: developer.id,
        name: developer.name,
        email: developer.email,
      },
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("POST Admin Developers Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
