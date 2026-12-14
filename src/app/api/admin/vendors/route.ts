import { NextResponse } from "next/server";
import { listTenantVendors } from "@/lib/itsm-admin";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const tenant = await getTenantContext("ADMIN");
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const query = searchParams.get("query");

    const result = await listTenantVendors({ tenant, category, query });
    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("❌ Failed to fetch vendors:", error);
    return NextResponse.json(
      { error: "Failed to fetch vendors" },
      { status: 500 }
    );
  }
}
