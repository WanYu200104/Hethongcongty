"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { apiFetch, ConfirmDialog, EmptyState, Menu, Modal, Select, toast } from "@/components/ui";
import { TopBarActions } from "@/components/TopBarActions";
import { formatVND } from "@/components/ui/format";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";

export const dynamic = "force-dynamic";

type SettingsMap = Record<string, string>;
type Holiday = { id: number; date: string; name: string; classId: number | null };
type Room = { id: number; name: string; gridLabel: string; defaultPrice: number; note?: string };
type ClassSlot = { id: number; weekday: number; startTime: string; endTime: string; teacherId: number | null; roomId: number; roomName: string; roomPrice: number };
type ClassItem = { id: number; name: string; slots: ClassSlot[]; teachers: { staffId: number; staffName: string; role: string }[] };
type StaffLite = { id: number; name: string };

const WEEKDAY_NAMES = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

const DEFAULTS: SettingsMap = {
  defaultTuition: "300000",
  vatTeacher: "10",
  vatRoom: "8",
  vatB4: "10",
  officeRent: "12800000",
  officeSessionRate: "400000",
  taSalary: "375000",
  refundBeforeFirst: "100",
  refundAfter12: "50",
  refundAfter3Plus: "0",
  refundThreshold1: "0",
  refundThreshold2: "2",
  mgmtFeeDefault: "10",
  cycleDay: "25",
  orgName: "Công ty TNHH Đào tạo Đắc Thành",
};

type Field = { key: string; label: string; hint?: string; kind?: "currency" | "percent" | "number" };

const SECTIONS: { title: string; note?: string; fields: Field[] }[] = [
  {
    title: "Học phí và phí quản lý",
    note: "Đổi học phí mặc định chỉ áp dụng cho lớp mới tạo — các lớp đã có giữ nguyên học phí/buổi của lớp.",
    fields: [
      { key: "defaultTuition", label: "Học phí mặc định / buổi", hint: "Chỉ dùng làm mặc định khi tạo lớp mới.", kind: "currency" },
      { key: "mgmtFeeDefault", label: "Phí quản lý mặc định", hint: "Áp cho lớp liên kết khi giáo viên chưa có tỉ lệ riêng.", kind: "percent" },
    ],
  },
  {
    title: "Thuế VAT",
    fields: [
      { key: "vatTeacher", label: "VAT tính cho giáo viên", kind: "percent" },
      { key: "vatRoom", label: "VAT nghiệm thu phòng", kind: "percent" },
      { key: "vatB4", label: "VAT tiền phòng", kind: "percent" },
    ],
  },
  {
    title: "Lương",
    fields: [
      { key: "taSalary", label: "Lương trợ giảng / buổi", kind: "currency" },
    ],
  },
  {
    title: "Chính sách hoàn phí",
    note: "Hoàn phí tính trên tiền đã đóng của tháng: trước buổi đầu tiên hoàn theo tỉ lệ đầu; đã học 1–2 buổi hoàn theo tỉ lệ giữa; từ 3 buổi trở lên hoàn theo tỉ lệ cuối.",
    fields: [
      { key: "refundBeforeFirst", label: "Hoàn trước buổi đầu tiên", kind: "percent" },
      { key: "refundAfter12", label: "Hoàn khi đã học 1–2 buổi", kind: "percent" },
      { key: "refundAfter3Plus", label: "Hoàn khi đã học từ 3 buổi", kind: "percent" },
      { key: "refundThreshold1", label: "Ngưỡng buổi đầu (buổi)", hint: "0 = trước buổi đầu tiên.", kind: "number" },
      { key: "refundThreshold2", label: "Ngưỡng buổi giữa (buổi)", hint: "2 = đã học 1–2 buổi thì áp tỉ lệ giữa.", kind: "number" },
    ],
  },
  {
    title: "Văn phòng và chu kỳ chốt",
    fields: [
      { key: "officeRent", label: "Tiền thuê văn phòng / tháng", hint: "Cố định theo tháng dương lịch, không mang sang tháng sau.", kind: "currency" },
      { key: "officeSessionRate", label: "Suất tiền phòng văn phòng / buổi", hint: "Dùng để quy đổi số buổi văn phòng chưa dùng.", kind: "currency" },
      { key: "cycleDay", label: "Ngày chốt chu kỳ nghiệm thu phòng", hint: "Chu kỳ chạy từ ngày 26 tháng trước đến ngày này của tháng hiện tại.", kind: "number" },
    ],
  },
];

/* Ngày ISO yyyy-mm-dd → dd/mm/yyyy. */
function fmtDate(iso: string): string {
  const [y, m, d] = (iso || "").split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/* Ô nhập có hậu tố đơn vị trong pill: tiền tệ hiển thị 300.000 + ₫,
   phần trăm hiển thị 10 + %. Giá trị lưu trong state vẫn là chuỗi số thô
   ("300000", "10") nên payload gửi lên server không đổi. */
function groupDigits(s: string): string {
  const d = (s || "").replace(/\D/g, "");
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function SettingInput({
  id,
  kind = "number",
  value,
  onChange,
}: {
  id: string;
  kind?: "currency" | "percent" | "number";
  value: string;
  onChange: (v: string) => void;
}) {
  const suffix = kind === "currency" ? "₫" : kind === "percent" ? "%" : null;
  const display = kind === "currency" ? groupDigits(value) : value;
  return (
    <div className="flex h-11 items-center rounded-[14px] bg-[var(--surface-subtle)] transition-all duration-150 ease-[var(--ease-snap)] focus-within:bg-[var(--surface-sheet)] focus-within:shadow-[0 0 0 3px var(--accent-ring)]">
      <input
        id={id}
        className="tnum h-full min-w-0 flex-1 bg-transparent px-3.5 text-[14px] text-[var(--ink-primary)] outline-none"
        inputMode="decimal"
        value={display}
        onChange={(e) => {
          const raw = e.target.value;
          if (kind === "currency") onChange(raw.replace(/\D/g, ""));
          else onChange(raw.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1"));
        }}
      />
      {suffix && (
        <span aria-hidden="true" className="shrink-0 pr-3.5 text-[14px] text-[var(--ink-muted)]">
          {suffix}
        </span>
      )}
    </div>
  );
}

function SettingSection({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-3 border-b border-[var(--hairline)] py-7 first:pt-1 md:grid-cols-[32%_68%] md:gap-6">
      <div>
        <h2 className="text-[15px] font-semibold text-[var(--ink-primary)]">{title}</h2>
        {note && (
          <p className="mt-1 text-[13px] leading-[1.45] text-[var(--ink-secondary)]">{note}</p>
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-7" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid gap-3 md:grid-cols-[32%_68%] md:gap-6">
          <div className="space-y-2">
            <div className="skeleton h-[18px] w-3/4" />
            <div className="skeleton h-[13px] w-full" />
          </div>
          <div className="soft-panel space-y-4 rounded-[22px] p-6">
            <div className="skeleton h-[40px] w-full rounded-full" />
            <div className="skeleton h-[40px] w-2/3 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<SettingsMap>(DEFAULTS);
  const [savedSettings, setSavedSettings] = useState<SettingsMap>(DEFAULTS);
  const [saving, setSaving] = useState(false);
  const hydrated = useRef(false);

  const [holDate, setHolDate] = useState("");
  const [holName, setHolName] = useState("");
  const [holClassId, setHolClassId] = useState("");
  const [holToDelete, setHolToDelete] = useState<Holiday | null>(null);
  // Số dấu điểm danh đã chấm trong ngày nghỉ định tạo (null = chưa cần hỏi).
  const [holAttWarn, setHolAttWarn] = useState<number | null>(null);

  const [roomModal, setRoomModal] = useState<{ mode: "create" | "edit"; room: Room } | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const [roomSaving, setRoomSaving] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch<SettingsMap>("/api/settings"),
    placeholderData: keepPreviousData,
  });
  const holidaysQuery = useQuery({
    queryKey: ["holidays"],
    queryFn: () => apiFetch<Holiday[]>("/api/holidays"),
    placeholderData: keepPreviousData,
  });
  const roomsQuery = useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<Room[]>("/api/rooms"),
    placeholderData: keepPreviousData,
  });
  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: () => apiFetch<ClassItem[]>("/api/classes"),
    placeholderData: keepPreviousData,
  });
  const staffQuery = useQuery({
    queryKey: ["staff"],
    queryFn: () => apiFetch<StaffLite[]>("/api/staff"),
    placeholderData: keepPreviousData,
  });

  const loading = settingsQuery.isPending || holidaysQuery.isPending || roomsQuery.isPending;
  const holidays = holidaysQuery.data ?? [];
  const rooms = roomsQuery.data ?? [];
  const classes = classesQuery.data ?? [];
  const staffById = new Map((staffQuery.data ?? []).map((s) => [s.id, s.name]));
  const roomById = new Map(rooms.map((r) => [r.id, r]));

  // Hydrate the editable form once from the server values; afterwards the
  // form is owned by the user until a successful save refetches.
  useEffect(() => {
    if (settingsQuery.data && !hydrated.current) {
      hydrated.current = true;
      const merged = { ...DEFAULTS, ...settingsQuery.data };
      setSettings(merged);
      setSavedSettings(merged);
    }
  }, [settingsQuery.data]);

  useEffect(() => {
    if (settingsQuery.isError || holidaysQuery.isError || roomsQuery.isError) {
      toast("Không tải được cài đặt", "error");
    }
  }, [settingsQuery.isError, holidaysQuery.isError, roomsQuery.isError]);

  const saveSettingsMutation = useMutation({
    mutationFn: (next: SettingsMap) =>
      apiFetch("/api/settings", { method: "PUT", body: JSON.stringify({ settings: next }) }),
    onSuccess: () => {
      toast("Đã lưu cài đặt");
      queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Không lưu được cài đặt", "error"),
  });

  const saveSettings = async () => {
    setSaving(true);
    try {
      await saveSettingsMutation.mutateAsync(settings);
      setSavedSettings(settings);
    } finally {
      setSaving(false);
    }
  };

  // Nút Lưu ở Top Bar phát sáng khi có thay đổi chưa lưu.
  const dirty = JSON.stringify(settings) !== JSON.stringify(savedSettings);

  const addHolidayMutation = useMutation({
    mutationFn: (body: { date: string; name: string; classId: number | null; deleteAttendance: boolean }) =>
      apiFetch<Holiday>("/api/holidays", { method: "POST", body: JSON.stringify(body) }),
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: ["holidays"] });
      const previous = queryClient.getQueryData<Holiday[]>(["holidays"]);
      const temp: Holiday = { id: -Date.now(), ...body };
      queryClient.setQueryData<Holiday[]>(["holidays"], (old) =>
        [...(old || []), temp].sort((a, b) => a.date.localeCompare(b.date)),
      );
      return { previous };
    },
    onError: (err, _body, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(["holidays"], ctx.previous);
      toast(err instanceof Error ? err.message : "Không thêm được ngày nghỉ", "error");
    },
    onSuccess: () => {
      setHolDate("");
      setHolName("");
      setHolClassId("");
      setHolAttWarn(null);
      toast("Đã thêm ngày nghỉ");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["holidays"] }),
  });

  const countAttendanceMutation = useMutation({
    mutationFn: async () => {
      const qs = new URLSearchParams({ date: holDate });
      if (holClassId) qs.set("classId", holClassId);
      return apiFetch<{ count: number }>(`/api/holidays/count?${qs.toString()}`);
    },
    onSuccess: (res) => {
      if (res.count > 0) setHolAttWarn(res.count);
      else addHolidayMutation.mutate({ date: holDate, name: holName, classId: holClassId ? Number(holClassId) : null, deleteAttendance: false });
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Không kiểm tra được điểm danh", "error"),
  });

  const addHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holDate) {
      toast("Chọn ngày nghỉ", "error");
      return;
    }
    await countAttendanceMutation.mutateAsync();
  };

  const confirmAddHoliday = async (deleteAttendance: boolean) => {
    setHolAttWarn(null);
    await addHolidayMutation.mutateAsync({
      date: holDate,
      name: holName,
      classId: holClassId ? Number(holClassId) : null,
      deleteAttendance,
    });
  };

  const deleteHolidayMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/holidays/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["holidays"] });
      const previous = queryClient.getQueryData<Holiday[]>(["holidays"]);
      queryClient.setQueryData<Holiday[]>(["holidays"], (old) => (old || []).filter((h) => h.id !== id));
      return { previous };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(["holidays"], ctx.previous);
      toast(err instanceof Error ? err.message : "Không xóa được ngày nghỉ", "error");
    },
    onSuccess: () => toast("Đã xóa ngày nghỉ"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["holidays"] }),
  });

  const deleteHoliday = async () => {
    if (!holToDelete) return;
    try {
      await deleteHolidayMutation.mutateAsync(holToDelete.id);
    } finally {
      setHolToDelete(null);
    }
  };

  const saveRoomMutation = useMutation({
    mutationFn: async (args: { mode: "create" | "edit"; room: Room }) => {
      const body = {
        name: args.room.name,
        gridLabel: args.room.gridLabel,
        defaultPrice: args.room.defaultPrice,
        note: args.room.note ?? "",
      };
      if (args.mode === "create") {
        return apiFetch<Room>("/api/rooms", { method: "POST", body: JSON.stringify(body) });
      }
      return apiFetch<Room>(`/api/rooms/${args.room.id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
    },
    onMutate: async (args) => {
      await queryClient.cancelQueries({ queryKey: ["rooms"] });
      const previous = queryClient.getQueryData<Room[]>(["rooms"]);
      if (args.mode === "create") {
        queryClient.setQueryData<Room[]>(["rooms"], (old) => [...(old || []), args.room]);
      } else {
        queryClient.setQueryData<Room[]>(["rooms"], (old) =>
          (old || []).map((r) => (r.id === args.room.id ? args.room : r)),
        );
      }
      return { previous };
    },
    onError: (err, _args, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(["rooms"], ctx.previous);
      toast(err instanceof Error ? err.message : "Không lưu được phòng", "error");
    },
    onSuccess: (_data, args) => {
      toast(args.mode === "create" ? "Đã thêm phòng" : "Đã lưu phòng");
      setRoomModal(null);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["rooms"] }),
  });

  const saveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModal) return;
    setRoomSaving(true);
    try {
      await saveRoomMutation.mutateAsync(roomModal);
    } finally {
      setRoomSaving(false);
    }
  };

  const deleteRoomMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/rooms/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["rooms"] });
      const previous = queryClient.getQueryData<Room[]>(["rooms"]);
      queryClient.setQueryData<Room[]>(["rooms"], (old) => (old || []).filter((r) => r.id !== id));
      return { previous };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(["rooms"], ctx.previous);
      toast(err instanceof Error ? err.message : "Không xóa được phòng", "error");
    },
    onSuccess: () => toast("Đã xóa phòng"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["rooms"] }),
  });

  const deleteRoom = async () => {
    if (!roomToDelete) return;
    try {
      await deleteRoomMutation.mutateAsync(roomToDelete.id);
    } finally {
      setRoomToDelete(null);
    }
  };

  return (
    <div className="max-w-[960px] space-y-8">
      <TopBarActions>
        <button
          type="button"
          className={`btn-primary transition-shadow duration-200 ${
            dirty ? "shadow-[0_0_0_3px_var(--focus-halo),0 6px 16px var(--accent-ring)]" : ""
          }`}
          onClick={saveSettings}
          disabled={saving || loading}
          title={dirty ? "Có thay đổi chưa lưu" : "Chưa có thay đổi"}
        >
          {saving ? "Đang lưu..." : "Lưu thay đổi"}
        </button>
      </TopBarActions>

      {loading ? (
        <SettingsSkeleton />
      ) : (
        <>
          <SettingSection title="Thông tin chung">
            <div className="soft-panel space-y-5 rounded-[22px] p-6">
              <div>
                <label className="label" htmlFor="set-orgName">Tên đơn vị</label>
                <input
                  id="set-orgName"
                  className="input"
                  value={settings.orgName ?? ""}
                  onChange={(e) => setSettings({ ...settings, orgName: e.target.value })}
                />
              </div>
            </div>
          </SettingSection>

          {SECTIONS.map((sec) => (
            <SettingSection key={sec.title} title={sec.title} note={sec.note}>
              <div className="soft-panel space-y-5 rounded-[22px] p-6">
                {sec.fields.map((f) => {
                  // Nhãn hoàn phí theo ngưỡng đang cài (như hệ gốc: nhãn đổi
                  // theo refundPartialMaxSessions / refundNoneFromSessions).
                  const label =
                    f.key === "refundAfter12"
                      ? `Hoàn khi đã học 1–${settings.refundThreshold2 || "2"} buổi`
                      : f.key === "refundAfter3Plus"
                        ? `Hoàn khi đã học từ ${Number(settings.refundThreshold2 || "2") + 1} buổi`
                        : f.label;
                  return (
                    <div key={f.key}>
                      <label className="label" htmlFor={`set-${f.key}`}>
                        {label}
                      </label>
                      <SettingInput
                        id={`set-${f.key}`}
                        kind={f.kind}
                        value={settings[f.key] ?? ""}
                        onChange={(v) => setSettings({ ...settings, [f.key]: v })}
                      />
                      {f.hint && <p className="mt-1 text-[13px] text-[var(--ink-muted)]">{f.hint}</p>}
                    </div>
                  );
                })}
              </div>
            </SettingSection>
          ))}

          <div className="rounded-[22px] border-2 border-[var(--accent-soft-ink)] bg-[var(--accent-soft-bg)] p-4">
            <p className="text-[14px] text-[var(--ink-primary)]">
              <b>Lịch học cố định, phòng và giá phòng của từng lớp</b> được thiết lập riêng cho từng lớp trong mục{" "}
              <b>Thiết lập lớp học</b> bên dưới (hoặc qua mục Lớp học). Hệ thống tự sinh lưới nghiệm thu phòng theo tháng
              từ lịch đã thiết lập — thay đổi ở đây có hiệu lực cho mọi chu kỳ chưa nghiệm thu.
            </p>
            <div className="mt-2">
              <Link href="/classes" className="btn-primary inline-flex">Mở danh sách lớp để thiết lập</Link>
            </div>
          </div>

          {/* Thiết lập lớp học */}
          <SettingSection
            title="Thiết lập lớp học"
            note="Lịch học cố định trong tuần, phòng và giá phòng từng buổi của mỗi lớp được set tại đây; hệ thống tự sinh lưới nghiệm thu phòng theo tháng từ lịch này, nhân sự chỉ vào kiểm tra và điều chỉnh ngoại lệ khi có thay đổi."
          >
            <div className="soft-panel overflow-x-auto rounded-[22px]">
              <table className="w-full min-w-[560px] text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--hairline)] text-left text-xs uppercase text-[var(--ink-muted)]">
                    <th className="px-4 py-2.5 font-medium">Lớp</th>
                    <th className="px-4 py-2.5 font-medium">Lịch học cố định</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {classes.map((c) => (
                    <tr key={c.id} className="border-b border-[var(--hairline)] last:border-0">
                      <td className="whitespace-nowrap px-4 py-2.5 font-medium">{c.name}</td>
                      <td className="px-4 py-2.5 text-[var(--ink-muted)]">
                        {c.slots.length
                          ? c.slots.map((s) => {
                              const teacher = s.teacherId != null ? staffById.get(s.teacherId) : undefined;
                              const price = s.roomPrice || roomById.get(s.roomId)?.defaultPrice || 0;
                              return `${WEEKDAY_NAMES[s.weekday]} ${s.startTime}–${s.endTime} · ${teacher || "—"} · ${s.roomName || "—"} · ${formatVND(price)}`;
                            }).map((line, i) => (
                              <span key={i} className="block whitespace-nowrap">{line}</span>
                            ))
                          : "Chưa set lịch"}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Link href={`/classes/${c.id}`} className="whitespace-nowrap font-medium text-[var(--ink-secondary)] hover:underline">
                          Thiết lập lớp
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {classes.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-4 py-2.5 text-[var(--ink-muted)]">Chưa có lớp nào.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </SettingSection>

          {/* Ngày nghỉ chung */}
          <SettingSection
            title="Ngày nghỉ chung"
            note="Ngày nghỉ toàn trung tâm (lễ, Tết) áp cho mọi lớp: buổi hôm đó không tính học phí, không tính tiền phòng và không cho điểm danh."
          >
            <form onSubmit={addHoliday} className="soft-panel mb-4 flex flex-wrap items-end gap-2 rounded-[22px] p-6">
              <div>
                <label className="label" htmlFor="hol-date">Ngày *</label>
                <VietnameseDatePicker value={holDate} onChange={setHolDate} ariaLabel="Ngày nghỉ" className="w-52" />
              </div>
              <div className="min-w-48 flex-1">
                <label className="label" htmlFor="hol-name">Lý do (lễ, nghỉ chung…)</label>
                <input id="hol-name" className="input" value={holName} onChange={(e) => setHolName(e.target.value)} placeholder="VD: Nghỉ lễ 2/9" />
              </div>
              <div>
                <label className="label">Phạm vi</label>
                <Select
                  value={holClassId}
                  options={[
                    { value: "", label: "Nghỉ chung toàn trung tâm" },
                    ...classes.map((c) => ({ value: String(c.id), label: `Riêng lớp ${c.name}` })),
                  ]}
                  onChange={(v) => setHolClassId(String(v))}
                  ariaLabel="Phạm vi ngày nghỉ"
                  className="w-56"
                />
              </div>
              <button type="submit" className="btn-ghost" disabled={countAttendanceMutation.isPending || addHolidayMutation.isPending}>
                {countAttendanceMutation.isPending ? "Đang kiểm tra..." : "Thêm ngày nghỉ"}
              </button>
              {holAttWarn != null && (
                <div className="mt-3 w-full rounded-[16px] border border-[#C79A3B] bg-[#C79A3B]/10 px-4 py-3">
                  <p className="text-[14px] text-[var(--ink-primary)]">
                    Ngày {fmtDate(holDate)} đã có {holAttWarn} dấu điểm danh
                    {holClassId === "" ? " trong toàn trung tâm" : " của lớp này"}. Tạo ngày nghỉ sẽ làm các dấu đó không còn
                    buổi để gắn vào. Bạn muốn xóa các dấu điểm danh đó hay giữ lại?
                  </p>
                  <div className="mt-2 flex flex-wrap justify-end gap-2">
                    <button type="button" className="btn-ghost" onClick={() => setHolAttWarn(null)}>Quay lại</button>
                    <button type="button" className="btn-ghost" onClick={() => confirmAddHoliday(false)}>
                      Giữ dấu, vẫn tạo ngày nghỉ
                    </button>
                    <button type="button" className="btn-primary" onClick={() => confirmAddHoliday(true)}>
                      Xóa dấu và tạo ngày nghỉ
                    </button>
                  </div>
                </div>
              )}
            </form>
            {holidays.length === 0 ? (
              <EmptyState title="Chưa có ngày nghỉ nào." />
            ) : (
              <div className="soft-panel divide-y divide-[var(--hairline)] overflow-hidden rounded-[22px]">
                {holidays.map((h) => (
                  <div key={h.id} className="group flex items-center gap-3 px-5 py-3.5">
                    <span className="tnum w-28 shrink-0 text-[14px] text-[var(--ink-primary)]">{fmtDate(h.date)}</span>
                    <span className="min-w-0 flex-1 text-[14px] text-[var(--ink-primary)]">{h.name}</span>
                    <span className="shrink-0 text-[13px] text-[var(--ink-muted)]">
                      {h.classId == null
                        ? "Nghỉ chung toàn trung tâm"
                        : `Riêng lớp ${classes.find((c) => c.id === h.classId)?.name ?? `#${h.classId}`}`}
                    </span>
                    <span className="flex shrink-0 justify-end opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <Menu
                        ariaLabel="Thao tác ngày nghỉ"
                        items={[{ label: "Xóa", danger: true, onClick: () => setHolToDelete(h) }]}
                      >
                        •••
                      </Menu>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SettingSection>

          {/* Phòng học */}
          <SettingSection title="Danh sách phòng và giá">
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setRoomModal({ mode: "create", room: { id: 0, name: "", gridLabel: "", defaultPrice: 0, note: "" } })}
              >
                Thêm phòng
              </button>
            </div>
            {rooms.length === 0 ? (
              <EmptyState title="Chưa có phòng nào." />
            ) : (
              <div className="soft-panel divide-y divide-[var(--hairline)] overflow-hidden rounded-[22px]">
                {rooms.map((r) => (
                  <div key={r.id} className="group flex items-center gap-3 px-5 py-3.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-medium text-[var(--ink-primary)]">{r.name}</span>
                      <span className="mt-0.5 block text-[13px] text-[var(--ink-muted)]">{r.gridLabel}</span>
                    </span>
                    <span className="tnum shrink-0 text-[14px] text-[var(--ink-primary)]">{formatVND(r.defaultPrice)}</span>
                    <span className="flex shrink-0 justify-end opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <Menu
                        ariaLabel="Thao tác phòng"
                        items={[
                          { label: "Sửa", onClick: () => setRoomModal({ mode: "edit", room: { ...r } }) },
                          { label: "Xóa", danger: true, onClick: () => setRoomToDelete(r) },
                        ]}
                      >
                        •••
                      </Menu>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SettingSection>
        </>
      )}

      <Modal
        open={roomModal !== null}
        onClose={() => setRoomModal(null)}
        title={roomModal?.mode === "edit" ? "Sửa phòng" : "Thêm phòng"}
      >
        {roomModal && (
          <form
            onSubmit={saveRoom}
            className="space-y-3"
          >
            <div>
              <label className="label" htmlFor="room-name">Tên phòng *</label>
              <input
                id="room-name"
                className="input"
                required
                value={roomModal.room.name}
                onChange={(e) => setRoomModal({ ...roomModal, room: { ...roomModal.room, name: e.target.value } })}
              />
            </div>
            <div>
              <label className="label" htmlFor="room-grid">Nhãn trên lưới nghiệm thu *</label>
              <input
                id="room-grid"
                className="input"
                value={roomModal.room.gridLabel}
                onChange={(e) => setRoomModal({ ...roomModal, room: { ...roomModal.room, gridLabel: e.target.value } })}
                placeholder="VD: P.40, Hội trường, Văn phòng"
              />
            </div>
            <div>
              <label className="label" htmlFor="room-price">Giá mặc định / buổi (đ) *</label>
              <input
                id="room-price"
                type="number"
                min={0}
                className="input"
                required
                value={roomModal.room.defaultPrice}
                onChange={(e) => setRoomModal({ ...roomModal, room: { ...roomModal.room, defaultPrice: Number(e.target.value) } })}
              />
            </div>
            <div>
              <label className="label" htmlFor="room-note">Ghi chú</label>
              <input
                id="room-note"
                className="input"
                value={roomModal.room.note ?? ""}
                onChange={(e) => setRoomModal({ ...roomModal, room: { ...roomModal.room, note: e.target.value } })}
              />
            </div>
            <p className="mt-2 text-xs text-[var(--ink-muted)]">
              Phòng mới hoặc giá mới sẽ tự xuất hiện thành hàng mới trên lưới nghiệm thu phòng khi có buổi học dùng nó.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setRoomModal(null)}>Hủy</button>
              <button type="submit" className="btn-primary" disabled={roomSaving}>
                {roomSaving ? "Đang lưu..." : "Lưu phòng"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={holToDelete !== null}
        title="Xóa ngày nghỉ"
        message={holToDelete ? `Xóa ngày nghỉ ${fmtDate(holToDelete.date)} (${holToDelete.name})?` : ""}
        onConfirm={deleteHoliday}
        onCancel={() => setHolToDelete(null)}
      />
      <ConfirmDialog
        open={roomToDelete !== null}
        title="Xóa phòng"
        message={roomToDelete ? `Xóa phòng ${roomToDelete.name}?` : ""}
        onConfirm={deleteRoom}
        onCancel={() => setRoomToDelete(null)}
      />
    </div>
  );
}
