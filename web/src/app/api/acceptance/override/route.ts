import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

const OVERRIDE_KINDS = ["cancel", "online", "room_change", "substitute", "extra", "makeup"] as const;

export async function POST(req: Request) {
  const auth = await requireAuth("acceptance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    classSessionId?: number;
    date?: string;
    kind?: string;
    roomId?: number | null;
    teacherId?: number | null;
    note?: string;
    applyToFollowingWeeks?: boolean;
  }>(req);
  // Override BẮT BUỘC có classSessionId (không có thì mồ côi — lỗi B4).
  if (!body.classSessionId || !body.date || !body.kind) {
    return fail("Thiếu buổi học (classSessionId), ngày hoặc loại override", 400);
  }
  if (!OVERRIDE_KINDS.includes(body.kind as never)) return fail("Loại override không hợp lệ", 400);
  const slot = await prisma.classSlot.findUnique({ where: { id: Number(body.classSessionId) } });
  if (!slot) return fail("Không tìm thấy buổi học (slot) tương ứng", 400);
  const date = parseDate(body.date)!;

  // Cảnh báo: tạo hủy/ngày lễ sau khi đã có dấu điểm danh (dấu vẫn nằm trong bảng).
  let warning: string | null = null;
  if (body.kind === "cancel") {
    const enrollments = await prisma.enrollment.findMany({ where: { classId: slot.classId }, select: { id: true } });
    const marked = await prisma.studentAttendance.count({
      where: { enrollmentId: { in: enrollments.map((e) => e.id) }, date },
    });
    if (marked > 0) {
      warning = `Buổi này đã có ${marked} dấu điểm danh; các dấu đó vẫn nằm trong bảng và sẽ hiện lại nếu xóa lệnh hủy.`;
    }
  }

  const override = await prisma.sessionOverride.create({
    data: {
      classSessionId: Number(body.classSessionId),
      date,
      kind: body.kind,
      roomId: body.roomId ? Number(body.roomId) : null,
      teacherId: body.teacherId ? Number(body.teacherId) : null,
      note: body.note ?? null,
      applyToFollowingWeeks: body.applyToFollowingWeeks ?? false,
    },
  });
  await logAudit(auth.user.id, "create-override", { id: override.id, kind: body.kind, date: body.date });
  return ok({ id: override.id, warning }, 201);
}
