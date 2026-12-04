import { prisma } from "@/lib/prisma";
import { fail, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

/**
 * Đổi phòng một buổi (tạo override room_change). Phạm vi:
 * - chỉ buổi đó, hoặc các tuần sau (applyToFollowingWeeks: tạo thêm override
 *   room_change cho cùng slot vào các ngày cùng thứ trong 12 tuần tiếp theo);
 * - alsoChangeDefault: đổi luôn phòng mặc định của lớp — update slot TẠI CHỖ,
 *   GIỮ id slot (B2/B4).
 */
export async function POST(req: Request) {
  const auth = await requireAuth("acceptance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    classSessionId?: number;
    date?: string;
    roomId?: number;
    applyToFollowingWeeks?: boolean;
    alsoChangeDefault?: boolean;
  }>(req);
  if (!body.classSessionId || !body.date || !body.roomId) {
    return fail("Thiếu buổi học, ngày hoặc phòng mới", 400);
  }
  const slot = await prisma.classSlot.findUnique({ where: { id: Number(body.classSessionId) } });
  if (!slot) return fail("Không tìm thấy buổi học (slot) tương ứng", 400);
  const room = await prisma.room.findUnique({ where: { id: Number(body.roomId) } });
  if (!room) return fail("Không tìm thấy phòng", 404);
  const date = parseDate(body.date)!;

  const created = await prisma.sessionOverride.create({
    data: {
      classSessionId: slot.id,
      date,
      kind: "room_change",
      roomId: room.id,
      applyToFollowingWeeks: body.applyToFollowingWeeks ?? false,
    },
  });
  let following = 0;
  if (body.applyToFollowingWeeks) {
    for (let w = 1; w <= 12; w++) {
      const d = new Date(date);
      d.setUTCDate(d.getUTCDate() + w * 7);
      const exists = await prisma.sessionOverride.findFirst({
        where: { classSessionId: slot.id, date: d, kind: "room_change" },
      });
      if (exists) continue;
      await prisma.sessionOverride.create({
        data: { classSessionId: slot.id, date: d, kind: "room_change", roomId: room.id },
      });
      following += 1;
    }
  }
  if (body.alsoChangeDefault) {
    // Update slot tại chỗ — GIỮ id slot, override cũ không bị mồ côi.
    await prisma.classSlot.update({ where: { id: slot.id }, data: { roomId: room.id } });
  }
  await logAudit(auth.user.id, "room-change", {
    classSessionId: slot.id,
    date: body.date,
    roomId: room.id,
    alsoChangeDefault: body.alsoChangeDefault ?? false,
  });
  return ok({ id: created.id, followingWeeks: following, defaultChanged: body.alsoChangeDefault ?? false }, 201);
}
