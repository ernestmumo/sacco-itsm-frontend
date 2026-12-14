import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getStellarDiagnosticsFeed,
  ingestStellarDiagnosticAlert,
} from "@/lib/itsm-telemetry";
import { toSettlementErrorResponse } from "@/lib/settlement";
import {
  type TenantContext,
  TenantUnauthorizedError,
  getTenantContext,
  toTenantErrorResponse,
} from "@/lib/tenant";

export const dynamic = "force-dynamic";

async function resolvePortalStaffTenant(): Promise<TenantContext | null> {
  try {
    return await getTenantContext("ADMIN");
  } catch (err) {
    if (!(err instanceof TenantUnauthorizedError)) throw err;
  }

  try {
    return await getTenantContext("DEVELOPER");
  } catch (err) {
    if (!(err instanceof TenantUnauthorizedError)) throw err;
  }

  return null;
}

function verifyWebhookSecret(req: NextRequest): boolean {
  const configuredSecret = process.env.STELLAR_WEBHOOK_SECRET?.trim();
  const providedSecret = req.headers.get("x-stellar-webhook-secret")?.trim();
  if (!configuredSecret || !providedSecret) return false;

  const expectedBuf = Buffer.from(configuredSecret, "utf8");
  const providedBuf = Buffer.from(providedSecret, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;

  return timingSafeEqual(expectedBuf, providedBuf);
}

export async function GET() {
  try {
    const tenant = await resolvePortalStaffTenant();
    if (!tenant) {
      return NextResponse.json(
        { error: "Authentication required (ADMIN or DEVELOPER)." },
        { status: 401 }
      );
    }

    const feed = await getStellarDiagnosticsFeed(tenant);
    return NextResponse.json(feed, { status: 200 });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    console.error("GET Stellar Diagnostics Error:", error);
    return NextResponse.json(
      { error: "Failed to load Stellar diagnostics" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const isSecretAuth = verifyWebhookSecret(req);
    const tenant = isSecretAuth ? null : await resolvePortalStaffTenant();

    if (!isSecretAuth && !tenant) {
      return NextResponse.json(
        { error: "Unauthorized Stellar diagnostic webhook caller." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const result = await ingestStellarDiagnosticAlert({
      tenant,
      isSecretAuth,
      body,
    });

    return NextResponse.json({ success: true, ...result }, { status: 200 });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("POST Stellar Diagnostics Webhook Error:", error);
    return NextResponse.json(
      { error: "Failed to process Stellar diagnostic alert" },
      { status: 500 }
    );
  }
}
