import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const classId = url.searchParams.get("classId");
  const status = url.searchParams.get("status");
  const students = await prisma.student.findMany({
    where: {
      ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
      ...(status ? { status } : {}),
      ...(classId
        ? { enrollments: { some: { classId: Number(classId) } } }
        : {}),
    },
    include: { enrollments: { select: { id: true, classId: true, class: { select: { name: true } } } } },
    orderBy: { name: "asc" },
    take: 500,
  });
  return ok(
    students.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      school: s.school ?? "",
      phone: s.phone ?? "",
      parentName: s.parentName ?? "",
      parentPhone: s.parentPhone ?? "",
      status: s.status,
      enrollments: s.enrollments.map((e) => ({ id: e.id, classId: e.classId, className: e.class.name })),
    }))
  );
}

async function nextCode(): Promise<string> {
  const last = await prisma.student.findFirst({ orderBy: { id: "desc" }, select: { code: true } });
  const n = last ? parseInt(last.code.replace(/\D/g, ""), 10) || 0 : 0;
  return `HS-${String(n + 1).padStart(4, "0")}`;
}

export async function POST(req: Request) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    name?: string;
    code?: string;
    school?: string;
    phone?: string;
    parentName?: string;
    parentPhone?: string;
    address?: string;
    status?: string;
  }>(req);
  if (!body.name) return fail("Thiếu tên học sinh", 400);
  const code = body.code?.trim() || (await nextCode());
  const existing = await prisma.student.findUnique({ where: { code } });
  if (existing) return fail(`Mã học sinh ${code} đã tồn tại`, 400);
  const student = await prisma.student.create({
    data: {
      code,
      name: body.name,
      school: body.school ?? null,
      phone: body.phone ?? null,
      parentName: body.parentName ?? null,
      parentPhone: body.parentPhone ?? null,
      address: body.address ?? null,
      status: body.status ?? "Đang học",
    },
  });
  await logAudit(auth.user.id, "create-student", { id: student.id, code, name: student.name });
  return ok({ id: student.id, code: student.code }, 201);
}
