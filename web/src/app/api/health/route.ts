import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Health check cho Render / load balancer: không chạm DB, không cần auth.
 */
export async function GET() {
  return NextResponse.json({ status: "ok", uptime: process.uptime() }, { status: 200 });
}
