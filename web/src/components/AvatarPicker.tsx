"use client";

import { useRef, useState } from "react";

/* Ảnh đại diện — chọn file, nén client-side rồi trả data URL cho component cha
   (cha tự gọi POST /api/accounts/avatar). Không lưu localStorage: ảnh phải
   sống trong DB để đồng bộ mọi thiết bị. */

export const AVATAR_MAX_PX = 256;
export const AVATAR_JPEG_QUALITY = 0.8;

/** Event window báo avatar đã đổi (detail: data URL mới, hoặc null khi xóa).
    Trang /accounts dispatch sau khi POST thành công; Sidebar lắng nghe để
    cập nhật vòng tròn ảnh ngay mà không chờ router.refresh() fetch lại RSC. */
export const AVATAR_CHANGED_EVENT = "avatar-changed";

/** Nén một File ảnh xuống tối đa AVATAR_MAX_PX (giữ tỉ lệ), trả data URL JPEG. */
export async function compressAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, AVATAR_MAX_PX / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không tạo được canvas để nén ảnh");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", AVATAR_JPEG_QUALITY);
}

/** Vòng tròn ảnh đại diện: hiện ảnh khi có, chữ cái đầu của tên khi chưa có. */
export function AvatarBadge({
  avatar,
  name,
  size = 32,
}: {
  avatar?: string | null;
  name: string;
  size?: number;
}) {
  const initial = (name.trim().charAt(0) || "?").toUpperCase();
  if (avatar) {
    return (
      <img
        src={avatar}
        alt={`Ảnh đại diện của ${name}`}
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45), background: "var(--accent-bg)", color: "var(--accent-ink)" }}
    >
      {initial}
    </span>
  );
}

export default function AvatarPicker({
  value,
  onChange,
  disabled = false,
  label = "Ảnh đại diện",
  name,
}: {
  /** Data URL hiện tại (null = chưa đặt ảnh). */
  value: string | null;
  /** Gọi với data URL đã nén, hoặc null khi xóa ảnh. */
  onChange: (avatar: string | null) => void;
  disabled?: boolean;
  label?: string;
  /** Tên dùng lấy chữ cái đầu khi chưa có ảnh (mặc định = label).
      Trang /accounts truyền username để vòng tròn chờ hiện đúng chữ cái
      của người dùng thay vì "Ả" của nhãn "Ảnh đại diện". */
  name?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onPick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Vui lòng chọn một file ảnh.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      onChange(await compressAvatar(file));
    } catch {
      setError("Không đọc được file ảnh này.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-3">
      <AvatarBadge avatar={value} name={name ?? label} size={56} />
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium text-[var(--ink-primary)]">{label}</p>
        <p className="text-xs text-[var(--ink-muted)]">
          Ảnh sẽ được nén về tối đa 256px (JPEG) trước khi lưu.
        </p>
        <div className="mt-1.5 flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            disabled={disabled || busy}
            onChange={(e) => {
              void onPick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => inputRef.current?.click()}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sheet)] px-3 py-1.5 text-[13px] font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] disabled:opacity-50"
          >
            {busy ? "Đang nén…" : value ? "Đổi ảnh" : "Chọn ảnh"}
          </button>
          {value && (
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => onChange(null)}
              className="rounded-full px-3 py-1.5 text-[13px] font-medium text-[var(--danger)] transition-colors duration-150 hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] disabled:opacity-50"
            >
              Xóa ảnh
            </button>
          )}
        </div>
        {error && <p className="mt-1 text-xs text-[var(--danger)]">{error}</p>}
      </div>
    </div>
  );
}
