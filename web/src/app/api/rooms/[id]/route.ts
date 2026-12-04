import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("settings");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{ name?: string; gridLabel?: string; defaultPrice?: number; note?: string }>(req);
  const room = await prisma.room.update({
    where: { id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.gridLabel !== undefined ? { gridLabel: body.gridLabel } : {}),
      ...(body.defaultPrice !== undefined ? { defaultPrice: Number(body.defaultPrice) } : {}),
      ...(body.note !== undefined ? { note: body.note } : {}),
    },
  }).catch(() => null);
  if (!room) return fail("Không tìm thấy phòng", 404);
  await logAudit(auth.user.id, "update-room", { id });
  return ok({ id: room.id, name: room.name, gridLabel: room.gridLabel, defaultPrice: room.defaultPrice, note: room.note ?? "" });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("settings");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const inUse = await prisma.classSlot.count({ where: { roomId: id } });
  if (inUse > 0) return fail("Phòng đang được dùng trong thời khóa biểu, không thể xóa", 400);
  await prisma.room.delete({ where: { id } }).catch(() => null);
  await logAudit(auth.user.id, "delete-room", { id });
  return ok({ deleted: true });
}
