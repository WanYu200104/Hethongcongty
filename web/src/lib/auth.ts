import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";

export const ALL_PERMISSIONS = [
  "classes",
  "tuitionStats",
  "attendance",
  "acceptance",
  "staff",
  "staffAttendance",
  "report",
  "settlement",
  "settings",
  "accounts",
] as const;

/* Nhãn tab theo hệ gốc (PERMISSION_CATALOG). Khóa quyền giữ nguyên như hệ
   mới (tuitionStats / staffAttendance) vì đã lưu trong DB và dùng khắp app;
   chỉ nhãn hiển thị khớp hệ gốc. */
export const PERMISSION_CATALOG: { key: string; label: string }[] = [
  { key: "classes", label: "Quản lý lớp học" },
  { key: "tuitionStats", label: "Thống kê học phí" },
  { key: "staff", label: "Quản lý nhân sự" },
  { key: "staffAttendance", label: "Quản lý chấm công" },
  { key: "attendance", label: "Điểm danh học sinh" },
  { key: "acceptance", label: "Nghiệm thu phòng" },
  { key: "settlement", label: "Đối soát lớp liên kết" },
  { key: "report", label: "Báo cáo" },
  { key: "settings", label: "Cài đặt" },
  { key: "accounts", label: "Quản lý tài khoản" },
];

export type SessionUser = {
  id: number;
  username: string;
  staffId: number | null;
  permissions: string[];
  avatar: string | null;
};

const SESSION_COOKIE = "session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password: string, salt: string): string {
  return crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
}

export function makeSalt(): string {
  return crypto.randomBytes(16).toString("hex");
}

export function verifyPassword(password: string, salt: string, hash: string): boolean {
  const computed = hashPassword(password, salt);
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function createSession(accountId: number): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await prisma.session.create({
    data: {
      tokenHash,
      accountId,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });
  return token;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const token = cookies().get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: { account: true },
    });
    if (!session || session.expiresAt < new Date()) return null;
    // Tài khoản đã khóa không dùng được phiên cũ (như hệ gốc resolveAuth).
    if (session.account.active === false) return null;
    const perms = Array.isArray(session.account.permissions)
      ? (session.account.permissions as string[])
      : [];
    return {
      id: session.account.id,
      username: session.account.username,
      staffId: session.account.staffId ?? null,
      permissions: perms,
      avatar: session.account.avatar ?? null,
    };
  } catch {
    return null;
  }
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** Trả { user } nếu có quyền, ngược lại { response } (401/403) để route return ngay. */
export async function requireAuth(permission?: string): Promise<{
  user: SessionUser | null;
  response?: NextResponse;
}> {
  const user = await getSessionUser();
  if (!user) {
    return { user: null, response: NextResponse.json({ ok: false, error: "Chưa đăng nhập" }, { status: 401 }) };
  }
  if (permission && !user.permissions.includes(permission)) {
    return { user: null, response: NextResponse.json({ ok: false, error: "Không có quyền thực hiện thao tác này" }, { status: 403 }) };
  }
  return { user };
}

/**
 * Phạm vi điểm danh của user: null = tất cả lớp (có quyền classes hoặc không gắn nhân sự);
 * ngược lại = danh sách classId mà nhân sự đó dạy/hỗ trợ (suy từ class_teachers, server-side).
 */
export async function getAttendanceScope(user: SessionUser): Promise<number[] | null> {
  if (user.permissions.includes("classes")) return null;
  if (!user.staffId) return null;
  const rows = await prisma.classTeacher.findMany({
    where: { staffId: user.staffId },
    select: { classId: true },
  });
  return rows.map((r) => r.classId);
}

export function hasPermission(user: SessionUser, permission: string): boolean {
  return user.permissions.includes(permission);
}

// ---- HTTP helpers dùng chung cho các route ----
export function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(error: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function readBody<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const text = await req.text();
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
}

// ---- Date helpers (UTC, tránh lệch múi giờ) ----
export function parseDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(`${s.slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fmtDate(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function monthOf(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const from = `${month}-01`;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const to = `${month}-${String(last).padStart(2, "0")}`;
  return { from, to };
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthList(fromMonth: string, toMonth: string): string[] {
  const out: string[] = [];
  let cur = fromMonth;
  while (cur <= toMonth) {
    out.push(cur);
    cur = addMonths(cur, 1);
  }
  return out;
}
