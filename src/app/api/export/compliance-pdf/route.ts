import { NextResponse } from "next/server";
import { generateTenantCompliancePdf } from "@/lib/itsm-admin";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const tenant = await getTenantContext("ADMIN");
    const { pdfBytes, filename } = await generateTenantCompliancePdf(tenant);

    return new NextResponse(pdfBytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("PDF Export Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error during PDF generation." },
      { status: 500 }
    );
  }
}
