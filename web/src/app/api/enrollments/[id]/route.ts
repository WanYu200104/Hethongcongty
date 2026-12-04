import { prisma } from "@/lib/prisma";
import { fail, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { hasTransfer } from "@/lib/ledger";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{
    studentId?: number;
    classId?: number;
    startDate?: string | null;
    endDate?: string | null;
    reservedFrom?: string | null;
    status?: string;
    note?: string;
  }>(req);
  const existing = await prisma.enrollment.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy ghi danh", 404);
  // Full record: mọi field đều phải có trong body (thiếu field là bị blank —
  // contract bắt buộc client gửi đủ; server chỉ giữ nguyên khi field vắng hẳn
  // để tránh vô tình xóa, nhưng vẫn yêu cầu đủ 7 field chính).
  const required = ["studentId", "classId", "startDate", "endDate", "reservedFrom", "status", "note"];
  const missing = required.filter((k) => !(k in body));
  if (missing.length) return fail(`Thiếu field ghi danh: ${missing.join(", ")} (PUT ghi danh phải gửi đủ record)`, 400);
  // Ghi danh đã chuyển học phí thì khóa bảo lưu (chuyển sang Bảo lưu bị từ chối).
  if (body.status === "Bảo lưu" && existing.status !== "Bảo lưu" && (await hasTransfer(id))) {
    return fail("Ghi danh đã chuyển học phí nên không được bảo lưu", 400);
  }
  const enr = await prisma.enrollment.update({
    where: { id },
    data: {
      studentId: Number(body.studentId),
      classId: Number(body.classId),
      startDate: parseDate(body.startDate),
      endDate: parseDate(body.endDate),
      reservedFrom: parseDate(body.reservedFrom),
      status: body.status!,
      note: body.note ?? null,
    },
  });
  await logAudit(auth.user.id, "update-enrollment", { id, status: enr.status });
  return ok({ id: enr.id });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  await prisma.enrollment.delete({ where: { id } }).catch(() => null);
  await logAudit(auth.user.id, "delete-enrollment", { id });
  return ok({ deleted: true });
}
