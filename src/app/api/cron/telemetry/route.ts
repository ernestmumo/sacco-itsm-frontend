import { NextRequest, NextResponse } from "next/server";
import { runTelemetrySweep } from "@/lib/itsm-telemetry";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const force =
      process.env.NODE_ENV !== "production" &&
      req.nextUrl.searchParams.get("force") === "true";

    const result = await runTelemetrySweep({ force });
    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    console.error("❌ Telemetry Cron Error:", error);
    return NextResponse.json(
      { error: "Failed to run telemetry" },
      { status: 500 }
    );
  }
}
