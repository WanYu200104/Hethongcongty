import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

// Khoản đối soát nộp/hoàn tiền của giáo viên (hệ gốc: addteachertransfer /
// deleteteachertransfer, quyền "settlement"; danh sách đọc theo hồ sơ nhân sự).
export async function GET(req: Request) {
  const auth = await requireAuth("staff");
  if (!auth.user) return auth.response!;
  const staffId = Number(new URL(req.url).searchParams.get("staffId"));
  if (!staffId) return fail("Thiếu nhân sự", 400);
  const rows = await prisma.teacherTransfer.findMany({
    where: { staffId },
    orderBy: { date: "asc" },
  });
  return ok(
    rows.map((t) => ({ id: t.id, date: fmtDate(t.date), amount: t.amount, note: t.note })),
  );
}

export async function POST(req: Request) {
  const auth = await requireAuth("settlement");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ staffId?: number; date?: string; amount?: number; note?: string }>(req);
  if (!body.staffId || !body.date || body.amount == null) {
    return fail("Thiếu nhân sự/ngày/số tiền", 400);
  }
  const staff = await prisma.staff.findUnique({ where: { id: Number(body.staffId) } });
  if (!staff) return fail("Không tìm thấy nhân sự", 404);
  const row = await prisma.teacherTransfer.create({
    data: {
      staffId: staff.id,
      date: parseDate(body.date)!,
      amount: Number(body.amount),
      note: body.note ?? "",
    },
  });
  await logAudit(auth.user.id, "teacher-transfer-added", {
    id: row.id,
    staffId: staff.id,
    amount: row.amount,
    date: body.date,
  });
  return ok({ id: row.id }, 201);
}
