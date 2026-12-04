import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { getSettingNum } from "@/lib/settings";
import { logAudit } from "@/lib/audit";
import { getCached } from "@/lib/cache";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

type SlotInput = { id?: number; weekday: number; startTime: string; endTime: string; roomId: number };
type TeacherInput = { staffId: number; role: string; salaryPerSession: number };

export async function GET() {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  const data = await getCached("classes:list", async () => {
    const classes = await prisma.class.findMany({
      include: {
        slots: { select: { id: true, weekday: true, startTime: true, endTime: true, roomId: true, room: { select: { name: true } } } },
        teachers: { select: { staffId: true, role: true, salaryPerSession: true, staff: { select: { name: true } } } },
        _count: { select: { enrollments: true } },
      },
      orderBy: { name: "asc" },
    });
    return classes.map((c) => ({
      id: c.id,
      name: c.name,
      subject: c.subject,
      grade: c.grade,
      type: c.type,
      defaultTuitionPerSession: c.defaultTuitionPerSession,
      slots: c.slots.map((s) => ({
        id: s.id,
        weekday: s.weekday,
        startTime: s.startTime,
        endTime: s.endTime,
        roomId: s.roomId,
        roomName: s.room.name,
      })),
      teachers: c.teachers.map((t) => ({
        staffId: t.staffId,
        staffName: t.staff.name,
        role: t.role,
        salaryPerSession: t.salaryPerSession,
      })),
      studentCount: c._count.enrollments,
    }));
  });
  return ok(data);
}

export async function POST(req: Request) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    name?: string;
    subject?: string;
    grade?: number;
    type?: string;
    defaultTuitionPerSession?: number;
    slots?: SlotInput[];
    teachers?: TeacherInput[];
  }>(req);
  if (!body.name || !body.subject || body.grade == null) return fail("Thiếu tên/môn/khối của lớp", 400);
  // C3: học phí mặc định của lớp mới lấy từ settings.defaultTuition.
  const tuition = body.defaultTuitionPerSession ?? (await getSettingNum("defaultTuition"));
  const cls = await prisma.class.create({
    data: {
      name: body.name,
      subject: body.subject,
      grade: Number(body.grade),
      type: body.type ?? "Liên kết",
      defaultTuitionPerSession: tuition,
      slots: {
        create: (body.slots ?? []).map((s) => ({
          weekday: Number(s.weekday),
          startTime: s.startTime,
          endTime: s.endTime,
          roomId: Number(s.roomId),
        })),
      },
      teachers: {
        create: (body.teachers ?? []).map((t) => ({
          staffId: Number(t.staffId),
          role: t.role,
          salaryPerSession: Number(t.salaryPerSession ?? 0),
        })),
      },
    },
    include: { slots: true, teachers: true },
  });
  await logAudit(auth.user.id, "create-class", { id: cls.id, name: cls.name });
  return ok({ id: cls.id }, 201);
}
