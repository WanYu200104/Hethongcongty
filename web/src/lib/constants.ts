/** Các hằng dùng chung — đặt ở lib để route/page không phải export thêm (Next.js cấm export lạ trong route/page). */

export const PAYMENT_METHODS = ["Tiền mặt", "Chuyển khoản", "Thầy/Cô"] as const;

export const ATTENDANCE_STATUSES = ["present", "excused", "unexcused", "online"] as const;

export const OVERRIDE_KINDS = ["cancel", "online", "room_change", "substitute", "extra", "makeup"] as const;
