import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

function serialize(r: { id: number; name: string; gridLabel: string; defaultPrice: number; note?: string | null }) {
  return { id: r.id, name: r.name, gridLabel: r.gridLabel, defaultPrice: r.defaultPrice, note: r.note ?? "" };
}

export async function GET() {
  const auth = await requireAuth();
  if (!auth.user) return auth.response!;
  const rooms = await prisma.room.findMany({ orderBy: { id: "asc" } });
  return ok(rooms.map(serialize));
}

export async function POST(req: Request) {
  const auth = await requireAuth("settings");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ name?: string; gridLabel?: string; defaultPrice?: number; note?: string }>(req);
  if (!body.name) return fail("Thiếu tên phòng", 400);
  const room = await prisma.room.create({
    data: {
      name: body.name,
      gridLabel: body.gridLabel ?? "",
      defaultPrice: Number(body.defaultPrice ?? 0),
      note: body.note ?? "",
    },
  });
  await logAudit(auth.user.id, "create-room", { id: room.id, name: room.name });
  return ok(serialize(room), 201);
}
