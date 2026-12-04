import { prisma } from "@/lib/prisma";
import { fail, getSessionUser, ok, readBody } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

/* Giới hạn ảnh đại diện: 200KB dữ liệu ảnh đã giải mã base64.
   AvatarPicker nén client-side xuống ≤256px JPEG ~0.8 trước khi gửi,
   nên ảnh hợp lệ thường chỉ vài chục KB. */
const MAX_AVATAR_BYTES = 200 * 1024;
const DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=]+)$/;

/** POST /api/accounts/avatar — đổi (hoặc xóa) ảnh đại diện.
 *  Body: { accountId?: number, avatar?: string | null }
 *  - Không truyền accountId = đổi ảnh của chính mình.
 *  - accountId khác id của mình: chỉ quản trị viên (quyền "accounts") được đổi.
 *  - avatar null / "" = xóa ảnh, về lại chữ cái đầu. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return fail("Chưa đăng nhập", 401);
  bustReadCache(); // mutation: mọi cache đọc phải hết hạn ngay (quy ước lib/cache.ts)

  const body = await readBody<{ accountId?: number; avatar?: string | null }>(req);
  const targetId = body.accountId ?? user.id;
  if (targetId !== user.id && !user.permissions.includes("accounts")) {
    return fail("Chỉ quản trị viên mới được đổi ảnh đại diện cho tài khoản khác", 403);
  }

  const raw = body.avatar ?? null;
  let avatar: string | null = null;
  if (raw !== null && raw !== "") {
    const m = DATA_URL_RE.exec(raw.trim());
    if (!m) return fail("Ảnh đại diện phải là ảnh (PNG/JPEG/WebP/GIF) dạng data URL", 400);
    const bytes = Buffer.from(m[2], "base64").length;
    if (bytes > MAX_AVATAR_BYTES) {
      return fail(`Ảnh đại diện quá lớn (tối đa ${MAX_AVATAR_BYTES / 1024}KB)`, 400);
    }
    avatar = raw.trim();
  }

  const existing = await prisma.account.findUnique({ where: { id: targetId } });
  if (!existing) return fail("Không tìm thấy tài khoản", 404);

  const updated = await prisma.account.update({
    where: { id: targetId },
    data: { avatar },
    select: { id: true, username: true, avatar: true },
  });
  await logAudit(user.id, avatar ? "update-avatar" : "remove-avatar", {
    id: updated.id,
    username: updated.username,
    by: user.id,
  });
  return ok({ id: updated.id, avatar: updated.avatar ?? null });
}
