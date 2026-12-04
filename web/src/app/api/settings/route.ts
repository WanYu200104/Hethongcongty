import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { getSettings, setSetting } from "@/lib/settings";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth("settings");
  if (!auth.user) return auth.response!;
  return ok(await getSettings());
}

export async function PUT(req: Request) {
  const auth = await requireAuth("settings");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ settings?: Record<string, unknown>; key?: string; value?: unknown }>(req);
  if (body.settings && typeof body.settings === "object") {
    for (const [key, value] of Object.entries(body.settings)) {
      await setSetting(key, String(value));
    }
    await logAudit(auth.user.id, "update-settings", { keys: Object.keys(body.settings) });
  } else if (body.key) {
    await setSetting(body.key, String(body.value ?? ""));
    await logAudit(auth.user.id, "update-settings", { keys: [body.key] });
  } else {
    return fail("Thiếu dữ liệu cài đặt", 400);
  }
  return ok(await getSettings());
}
