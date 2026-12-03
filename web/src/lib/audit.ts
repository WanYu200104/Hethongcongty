import { prisma } from "./prisma";

export async function logAudit(
  actorId: number | null | undefined,
  action: string,
  detail?: string | Record<string, unknown> | null
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actorId ?? null,
        action,
        detail: detail == null ? null : typeof detail === "string" ? detail : JSON.stringify(detail),
      },
    });
  } catch {
    // Audit không được làm hỏng nghiệp vụ chính.
  }
}
