import { NextResponse } from "next/server";
import { buildMemberDpaExport } from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function GET() {
  try {
    const tenant = await getTenantContext("MEMBER");
    const dataPayload = await buildMemberDpaExport(tenant);

    return new NextResponse(JSON.stringify(dataPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${tenant.saccoSlug}_data_export.json"`,
      },
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("DPA Data Export Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
