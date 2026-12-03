import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clearSessionCookie, getSessionUser, ok } from "@/lib/auth";
import crypto from "crypto";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getSessionUser();
  if (user) {
    const token = (await import("next/headers").then((m) => m.cookies())).get("session")?.value;
    if (token) {
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      await prisma.session.deleteMany({ where: { tokenHash } });
    }
  }
  const res = NextResponse.json({ ok: true, data: { loggedOut: true } });
  res.headers.set("Set-Cookie", clearSessionCookie());
  return res;
}
