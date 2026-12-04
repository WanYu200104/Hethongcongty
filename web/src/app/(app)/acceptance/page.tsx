"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { EmptyState, Modal, Select, apiFetch } from "@/components/ui";
import { formatVND, VND } from "@/components/ui/format";
import GlassMonthStepper, { type MonthValue } from "@/components/ui/GlassMonthStepper";
import GlassSegmentedControl from "@/components/ui/GlassSegmentedControl";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";
import HorizontalScrollBoard from "@/components/ui/HorizontalScrollBoard";
import SoftKpiGrid from "@/components/ui/SoftKpiGrid";
import { TopBarActions } from "@/components/TopBarActions";
import {
  DataTable,
  PageHeader,
  TableSkeleton,
  TD,
  TH,
  THead,
  TR,
} from "@/components/primitives";

export const dynamic = "force-dynamic";

function fmtMoney(n: number | null | undefined): string {
  return formatVND(n);
}

interface AccSession {
  classSessionId: number;
  classId: number;
  className: string;
  teacherName?: string;
  startTime: string;
  endTime: string;
  roomId?: number;
  roomName: string;
  price?: number;
  isCancelled?: boolean;
  isOnline?: boolean;
  isHoliday?: boolean;
  officeCovered?: boolean;
}

interface AccDay {
  date: string;
  sessions: AccSession[];
}

interface AccWeek {
  label: string;
  days: AccDay[];
}

interface RoomRow {
  roomLabel?: string;
  roomName?: string;
  count?: number;
  amount?: number;
}

interface B5Row {
  key?: string;
  label?: string;
  count?: number;
  unitPrice?: number | null;
  vatPercent?: number;
  amountBeforeVat?: number;
  amountAfterVat?: number;
  note?: string;
}

interface B5SectionData {
  from?: string;
  to?: string;
  rows?: B5Row[];
  totalBeforeVat?: number;
  totalAfterVat?: number;
}

interface AcceptanceData {
  month: string;
  weeks: AccWeek[];
  b1?: { byTeacher?: Record<string, unknown>[]; totals?: Record<string, unknown> };
  b2?: { byClass?: Record<string, unknown>[] };
  b3?: { weeks?: { label: string; byRoom: RoomRow[] }[] };
  b4?: { totalCount?: number; totalBeforeVat?: number; vat?: number; totalAfterVat?: number; byRoom?: RoomRow[] };
  b5?: {
    cycleStart?: string;
    cycleEnd?: string;
    prev?: B5SectionData;
    current?: B5SectionData;
    officeRate?: number;
    officeSlots?: number;
    officeRent?: number;
    officeRoomName?: string;
    officeUsedCount?: number;
    officeUnusedCount?: number;
    officeAmount?: number;
    totalBeforeVat?: number;
    vatPercent?: number;
    vat?: number;
    totalAfterVat?: number;
    tailStart?: string;
    tailEnd?: string;
    tailCount?: number;
    tailAmount?: number;
  };
  orphans?: { overrideId: number; className: string; date: string; reason: string }[];
}

interface Room {
  id: number;
  name: string;
  gridLabel?: string;
  defaultPrice?: number;
}

const OVERRIDE_KINDS: { value: string; label: string }[] = [
  { value: "cancel", label: "Hủy buổi" },
  { value: "online", label: "Học online (không tính tiền phòng)" },
  { value: "room_change", label: "Đổi phòng buổi này" },
  { value: "substitute", label: "Dạy thay" },
  { value: "extra", label: "Thêm buổi" },
  { value: "makeup", label: "Học bù" },
];

function currentMonthValue(): MonthValue {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function monthStrToValue(m: string): MonthValue {
  const [y, mo] = m.split("-").map(Number);
  return { year: y || new Date().getFullYear(), month: mo || 1 };
}

function valueToMonthStr(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}

function fmtDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const wd = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][dt.getDay()];
  return `${wd} ${d}/${m}`;
}

function fmtDMY(iso?: string): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d}/${m}/${y}`;
}

function cellVal(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && v !== null) return String(v);
  }
  return "—";
}

function numVal(row: Record<string, unknown>, keys: string[]): number | undefined {
  for (const k of keys) {
    const v = row[k];
    if (typeof v === "number") return v;
  }
  return undefined;
}

type TabId = "grid" | "b1" | "b2" | "b3" | "b4" | "b5" | "orphans";

export default function AcceptancePage() {
  const [monthValue, setMonthValue] = useState<MonthValue>(currentMonthValue());
  const month = valueToMonthStr(monthValue);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<TabId>("grid");

  const queryClient = useQueryClient();
  const {
    data,
    isPending,
    error: queryError,
  } = useQuery({
    queryKey: ["acceptance", month],
    queryFn: () => apiFetch<AcceptanceData>(`/api/acceptance?month=${month}`),
    placeholderData: keepPreviousData,
  });
  const { data: rooms = [] } = useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<Room[]>("/api/rooms"),
    placeholderData: keepPreviousData,
  });
  const loading = isPending && !data;
  const loadError = queryError instanceof Error ? queryError.message : "";
  const shownError = error || loadError;

  // Modal buổi
  const [selected, setSelected] = useState<AccSession | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [roomId, setRoomId] = useState<number | "">("");
  const [applyFollowing, setApplyFollowing] = useState(false);
  const [alsoDefault, setAlsoDefault] = useState(false);
  const [kind, setKind] = useState("cancel");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  // Sao chép
  const [fromWeek, setFromWeek] = useState("");
  const [toWeek, setToWeek] = useState("");
  const [fromCycle, setFromCycle] = useState("");
  const [toCycle, setToCycle] = useState("");

  async function postJson(url: string, body: unknown) {
    return apiFetch(url, { method: "POST", body: JSON.stringify(body) });
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["acceptance", month] });
  }

  function openSession(s: AccSession, date: string) {
    setSelected(s);
    setSelectedDate(date);
    setRoomId(s.roomId ?? "");
    setApplyFollowing(false);
    setAlsoDefault(false);
    setKind("cancel");
    setNote("");
    setError("");
    setMsg("");
  }

  async function doRoomChange() {
    if (!selected || roomId === "") return;
    setBusy(true);
    setError("");
    try {
      await postJson("/api/acceptance/room-change", {
        classSessionId: selected.classSessionId,
        date: selectedDate,
        roomId: Number(roomId),
        applyToFollowingWeeks: applyFollowing,
        alsoChangeDefault: alsoDefault,
      });
      setMsg("Đã đổi phòng buổi học.");
      setSelected(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đổi được phòng");
    } finally {
      setBusy(false);
    }
  }

  async function doOverride() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await postJson("/api/acceptance/override", {
        classSessionId: selected.classSessionId,
        date: selectedDate,
        kind,
        roomId: roomId === "" ? undefined : Number(roomId),
        note: note || undefined,
        applyToFollowingWeeks: applyFollowing,
      });
      setMsg("Đã lưu thay đổi buổi học.");
      setSelected(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được thay đổi buổi học");
    } finally {
      setBusy(false);
    }
  }

  async function doDeleteOverride(id: number) {
    if (!confirm("Xóa thay đổi này?")) return;
    setBusy(true);
    try {
      await apiFetch(`/api/acceptance/override/${id}`, { method: "DELETE" });
      setMsg("Đã xóa thay đổi.");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xóa được thay đổi");
    } finally {
      setBusy(false);
    }
  }

  async function doCopyWeek() {
    if (!fromWeek || !toWeek) return;
    setBusy(true);
    setError("");
    try {
      await postJson("/api/acceptance/copy-week", { fromWeekStart: fromWeek, toWeekStart: toWeek });
      setMsg("Đã sao chép tuần.");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không sao chép được tuần");
    } finally {
      setBusy(false);
    }
  }

  async function doCopyCycle() {
    if (!fromCycle || !toCycle) return;
    setBusy(true);
    setError("");
    try {
      await postJson("/api/acceptance/copy-cycle", { fromMonth: fromCycle, toMonth: toCycle });
      setMsg("Đã sao chép sang chu kỳ sau.");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không sao chép được chu kỳ");
    } finally {
      setBusy(false);
    }
  }

  // Lưới theo tuần: hàng = loại phòng + giá, cột = ngày
  const weeks = data?.weeks ?? [];
  const roomRows = useMemo(() => {
    const map = new Map<string, { roomName: string; price?: number; label: string }>();
    for (const w of weeks) {
      for (const d of w.days) {
        for (const s of d.sessions) {
          const key = `${s.roomName} — ${fmtMoney(s.price)}`;
          if (!map.has(key)) map.set(key, { roomName: s.roomName, price: s.price, label: key });
        }
      }
    }
    return [...map.values()];
  }, [weeks]);

  const orphans = data?.orphans ?? [];

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "grid", label: "Lưới theo tuần" },
    { id: "b1", label: "Theo giáo viên" },
    { id: "b2", label: "Theo lớp" },
    { id: "b3", label: "Theo tuần" },
    { id: "b4", label: "Tiền phòng tháng" },
    { id: "b5", label: "Hóa đơn chu kỳ" },
    { id: "orphans", label: "Chưa phân loại", count: orphans.length || undefined },
  ];

  return (
    <div className="space-y-6">
      <TopBarActions>
        <GlassMonthStepper value={monthValue} onChange={setMonthValue} />
        <button
          type="button"
          onClick={() => window.print()}
          className="glass-bubble flex h-10 items-center rounded-full px-4 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
        >
          Xuất báo cáo
        </button>
      </TopBarActions>
      <PageHeader title="Nghiệm thu phòng" />

      {shownError && (
        <div className="border-l-2 border-[var(--danger)] bg-[var(--bg-panel)] px-3 py-2 text-[15px] text-[var(--danger)]">
          {shownError}
        </div>
      )}
      {msg && (
        <div className="border-l-2 border-[var(--dot-positive)] bg-[var(--bg-panel)] px-3 py-2 text-[15px] text-[var(--ink-secondary)]">
          {msg}
        </div>
      )}

      <div className="overflow-x-auto pb-1">
        <GlassSegmentedControl
          items={tabs}
          value={tab}
          onChange={(id) => setTab(id as TabId)}
        />
      </div>

      {loading ? (
        <TableSkeleton columns={[{ width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }]} rows={8} />
      ) : (
        <>
      {tab === "grid" && (
        <div className="space-y-6">
          {weeks.length === 0 && (
            <EmptyState title="Không có buổi học nào trong tháng này." />
          )}
          {weeks.map((w) => {
            const dayCount = w.days.length || 1;
            const gridCols = `184px repeat(${dayCount}, minmax(176px, 1fr))`;
            const minWidth = Math.max(1280, 184 + dayCount * 176);
            return (
            <section key={w.label} className="soft-panel min-w-0 max-w-full rounded-[22px] p-6">
              <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">{w.label}</h2>
              <HorizontalScrollBoard minWidth={`${minWidth}px`}>
                  {/* Hàng tiêu đề ngày */}
                  <div
                    className="grid border-b border-[var(--border-subtle)]"
                    style={{ gridTemplateColumns: gridCols }}
                  >
                    <div className="sticky left-0 z-20 border-r border-[var(--border-subtle)] bg-[var(--surface-sheet)] px-3 py-2.5 text-left text-xs font-medium text-[var(--ink-muted)]">
                      Loại phòng + giá
                    </div>
                    {w.days.map((d) => (
                      <div key={d.date} className="tnum px-3 py-2.5 text-center text-xs font-medium text-[var(--ink-muted)]">
                        {fmtDay(d.date)}
                      </div>
                    ))}
                  </div>
                  {/* Một hàng lưới cho mỗi loại phòng + giá */}
                  {roomRows.map((row) => (
                    <div
                      key={row.label}
                      className="grid border-b border-[var(--border-subtle)] last:border-b-0"
                      style={{ gridTemplateColumns: gridCols }}
                    >
                      <div className="sticky left-0 z-20 border-r border-[var(--border-subtle)] bg-[var(--surface-sheet)] px-3 py-3 align-top">
                        <p className="whitespace-nowrap text-[15px] font-semibold text-[var(--ink-primary)]">{row.roomName}</p>
                        <p className="tnum mt-0.5 whitespace-nowrap text-[13px] text-[var(--ink-muted)]">
                          {row.price !== undefined ? `${fmtMoney(row.price)} / buổi` : "—"}
                        </p>
                      </div>
                      {w.days.map((d) => {
                        const cellSessions = d.sessions.filter(
                          (s) => `${s.roomName} — ${fmtMoney(s.price)}` === row.label,
                        );
                        return (
                          <div key={d.date} className="px-1.5 py-2 align-top">
                            {cellSessions.map((s) => {
                              const roomDefault = rooms.find((r) => r.id === s.roomId)?.defaultPrice;
                              const customRate =
                                !s.isCancelled &&
                                roomDefault !== undefined &&
                                s.price !== undefined &&
                                s.price !== roomDefault;
                              return (
                              <button
                                key={`${s.classSessionId}-${d.date}-${s.startTime}`}
                                type="button"
                                onClick={() => openSession(s, d.date)}
                                className={`mb-1.5 flex w-full cursor-pointer flex-col gap-1.5 rounded-[16px] border border-black/[0.04] bg-[var(--surface-subtle)] p-3.5 text-left transition-all duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] ${
                                  s.isCancelled ? "opacity-70" : ""
                                }`}
                              >
                                <span className={`text-[14px] font-semibold leading-snug ${s.isCancelled ? "text-[var(--ink-muted)]" : "text-[var(--ink-primary)]"}`}>
                                  {s.className}
                                  {s.isCancelled && " — Đã hủy"}
                                  {s.isOnline && " — Online"}
                                </span>
                                <span className="text-[12.5px] font-medium tabular-nums text-[var(--ink-secondary)]">
                                  {s.startTime} – {s.endTime}
                                </span>
                                {s.teacherName && (
                                  <span className="text-[12.5px] leading-snug text-[var(--ink-muted)]">
                                    {s.teacherName}
                                  </span>
                                )}
                                {(s.officeCovered || customRate) && (
                                  <span className="flex flex-wrap gap-1">
                                    {s.officeCovered && (
                                      <span className="mt-0.5 w-fit rounded-full bg-black/[0.04] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                                        Tiền văn phòng
                                      </span>
                                    )}
                                    {customRate && (
                                      <span className="tnum mt-0.5 w-fit rounded-full bg-black/[0.04] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                                        {fmtMoney(s.price)}
                                      </span>
                                    )}
                                  </span>
                                )}
                              </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  ))}
              </HorizontalScrollBoard>
              <p className="mt-3 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
                Buổi hủy hiển thị mờ kèm “Đã hủy”, không tính vào tổng. Buổi online
                không tính tiền phòng. Buổi “Tiền văn phòng” được trừ vào
                tiền thuê văn phòng cố định 12.800.000đ/tháng.
              </p>
            </section>
            );
          })}

          {/* Sao chép tuần / chu kỳ */}
          <div className="soft-panel grid gap-8 rounded-[22px] p-6 md:grid-cols-2">
            <section>
              <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">Sao chép tuần</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Từ tuần bắt đầu ngày</label>
                  <VietnameseDatePicker value={fromWeek} onChange={setFromWeek} ariaLabel="Từ tuần bắt đầu ngày" className="w-full" />
                </div>
                <div>
                  <label className="label">Sang tuần bắt đầu ngày</label>
                  <VietnameseDatePicker value={toWeek} onChange={setToWeek} ariaLabel="Sang tuần bắt đầu ngày" className="w-full" />
                </div>
              </div>
              <button type="button" className="btn-primary mt-3" disabled={busy || !fromWeek || !toWeek} onClick={doCopyWeek}>
                Sao chép tuần
              </button>
            </section>
            <section>
              <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">Sao chép sang chu kỳ sau</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" id="from-cycle-label">Từ tháng</label>
                  <GlassMonthStepper
                    value={fromCycle ? monthStrToValue(fromCycle) : monthValue}
                    onChange={(v) => setFromCycle(valueToMonthStr(v))}
                  />
                </div>
                <div>
                  <label className="label" id="to-cycle-label">Sang tháng</label>
                  <GlassMonthStepper
                    value={toCycle ? monthStrToValue(toCycle) : monthValue}
                    onChange={(v) => setToCycle(valueToMonthStr(v))}
                  />
                </div>
              </div>
              <button type="button" className="btn-primary mt-3" disabled={busy || !fromCycle || !toCycle} onClick={doCopyCycle}>
                Sao chép chu kỳ
              </button>
            </section>
          </div>
        </div>
      )}

      {tab === "b1" && (
        <GenericTable
          title="Buổi theo giáo viên"
          rows={(data?.b1?.byTeacher ?? []) as Record<string, unknown>[]}
          nameKeys={["staffName", "teacherName", "name"]}
        />
      )}

      {tab === "b2" && (
        <GenericTable
          title="Buổi theo lớp"
          rows={(data?.b2?.byClass ?? []) as Record<string, unknown>[]}
          nameKeys={["className", "name"]}
        />
      )}

      {tab === "b3" && (
        <section className="soft-panel rounded-[22px] p-6">
          <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">Tổng phòng theo tuần</h2>
          <p className="mb-3 text-[15px] leading-[1.45] text-[var(--ink-secondary)]">
            Bao gồm dòng “Tuần tháng trước chưa nghiệm thu” (26 tháng trước → cuối
            tháng trước) nếu có.
          </p>
          {(data?.b3?.weeks ?? []).length === 0 && (
            <EmptyState title="Chưa có dữ liệu." />
          )}
          {(data?.b3?.weeks ?? []).map((w) => (
            <div key={w.label} className="mb-4">
              <h3 className="mb-1 text-[15px] font-medium text-[var(--ink-primary)]">{w.label}</h3>
              <RoomRowsTable rows={w.byRoom ?? []} />
            </div>
          ))}
        </section>
      )}

      {tab === "b4" && (
        <section className="soft-panel rounded-[22px] p-6">
          <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">Tiền phòng tháng dương lịch (VAT 10%)</h2>
          <div className="mb-4">
            <SoftKpiGrid
              items={[
                { label: "Số buổi", value: String(data?.b4?.totalCount ?? 0) },
                { label: "Trước VAT", value: <VND value={data?.b4?.totalBeforeVat} /> },
                { label: "VAT 10%", value: <VND value={data?.b4?.vat} /> },
                { label: "Sau VAT", value: <VND value={data?.b4?.totalAfterVat} /> },
              ]}
            />
          </div>
          <RoomRowsTable rows={data?.b4?.byRoom ?? []} />
          <p className="mt-3 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
            Tính theo tháng dương lịch (ngày 1 → cuối tháng), VAT 10%. Buổi học
            online loại khỏi bảng này.
          </p>
        </section>
      )}

      {tab === "b5" && (
        <section className="soft-panel rounded-[22px] p-6">
          <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">B5 — Tiền phòng với Trung tâm đào tạo (chu kỳ 26 → 25)</h2>
          <p className="mb-4 max-w-3xl text-[15px] leading-[1.45] text-[var(--ink-secondary)]">
            Bảng đối soát với TTĐT cho chu kỳ {fmtDMY(data?.b5?.cycleStart)} → {fmtDMY(data?.b5?.cycleEnd)}, gồm phần
            tháng trước còn lại và phần phát sinh trong tháng, mỗi loại phòng có số phòng, đơn giá, VAT và thành
            tiền trước/sau VAT. Mỗi ngày, một buổi dùng phòng nhỏ được trừ vào tiền văn phòng: buổi đó không tính
            tiền phòng ở dòng phòng nhỏ mà tính là buổi dùng văn phòng (Vp).
          </p>
          <div className="space-y-4">
            <B5Section title={`Tháng trước (còn lại) — ${fmtDMY(data?.b5?.prev?.from)} → ${fmtDMY(data?.b5?.prev?.to)}`} sec={data?.b5?.prev} />
            <B5Section title={`Phát sinh trong tháng — ${fmtDMY(data?.b5?.current?.from)} → ${fmtDMY(data?.b5?.current?.to)}`} sec={data?.b5?.current} />
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <SoftKpiGrid
                items={[
                  { label: "Trước VAT", value: <VND value={data?.b5?.totalBeforeVat} /> },
                  { label: `VAT ${data?.b5?.vatPercent ?? 8}%`, value: <VND value={data?.b5?.vat} /> },
                  { label: "Tổng sau VAT", value: <VND value={data?.b5?.totalAfterVat} /> },
                ]}
              />
              {(data?.b5?.officeSlots ?? 0) > 0 && (
                <p className="tnum mt-3 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
                  Phần văn phòng trong bảng: {data?.b5?.officeUsedCount ?? 0} buổi dùng văn phòng +{" "}
                  {data?.b5?.officeUnusedCount ?? 0} suất {data?.b5?.officeRoomName ?? "Văn phòng"} (Chưa khai thác),
                  giá quy đổi {fmtMoney(data?.b5?.officeRate)}/buổi → {fmtMoney(data?.b5?.officeAmount)}, bằng tiền
                  thuê văn phòng cố định {fmtMoney(data?.b5?.officeRent)}/tháng.
                </p>
              )}
              <p className="tnum mt-2 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
                Phần đuôi {fmtDMY(data?.b5?.tailStart)} → {fmtDMY(data?.b5?.tailEnd)}: {data?.b5?.tailCount ?? 0} buổi dùng
                phòng ({fmtMoney(data?.b5?.tailAmount)} chưa VAT) — không tính vào bảng này, chuyển sang chu kỳ sau.
              </p>
            </div>
          </div>
        </section>
      )}

      {tab === "orphans" && (
        <section className="soft-panel rounded-[22px] p-6">
          <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">Chưa phân loại</h2>
          <p className="mb-3 text-[15px] leading-[1.45] text-[var(--ink-secondary)]">
            Những thay đổi này không còn gắn với buổi học nào. Hãy xóa hoặc
            tạo lại cho buổi tương ứng.
          </p>
          {orphans.length === 0 ? (
            <EmptyState title="Không có mục nào chưa phân loại." />
          ) : (
            <DataTable>
              <THead>
                <TR>
                  <TH>Lớp</TH>
                  <TH>Ngày</TH>
                  <TH>Lý do</TH>
                  <TH>{""}</TH>
                </TR>
              </THead>
              <tbody>
                {orphans.map((o) => (
                  <TR key={o.overrideId}>
                    <TD className="whitespace-nowrap">{o.className}</TD>
                    <TD className="whitespace-nowrap tabular-nums">{o.date}</TD>
                    <TD><span className="block max-w-[320px]">{o.reason}</span></TD>
                    <TD align="right">
                      <button type="button" className="btn-ghost" disabled={busy} onClick={() => doDeleteOverride(o.overrideId)}>
                        Xóa
                      </button>
                    </TD>
                  </TR>
                ))}
              </tbody>
            </DataTable>
          )}
        </section>
      )}
        </>
      )}

      {/* Modal buổi */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected ? selected.className : "Buổi học"}>
        {selected && (
          <div>
            <p className="mb-4 text-[15px] leading-[1.45] tabular-nums text-[var(--ink-secondary)]">
              {selectedDate} · {selected.startTime}–{selected.endTime} · Phòng hiện tại: {selected.roomName}
              {selected.teacherName ? ` · GV: ${selected.teacherName}` : ""}
              {selected.isCancelled ? " · Đã hủy" : ""}
            </p>

            <h3 className="mb-2 text-lg font-semibold text-[var(--ink-primary)]">Đổi phòng buổi này</h3>
            <p className="mb-2 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
              Phạm vi: chỉ đổi phòng của buổi này, trừ khi tích chọn “áp dụng các tuần
              sau”. Muốn đổi luôn phòng mặc định của lớp thì tích thêm ô bên dưới.
            </p>
            <label className="label" htmlFor="modal-room">Phòng mới</label>
            <Select
              value={roomId}
              options={[{ value: "", label: "— Chọn phòng —" }, ...rooms.map((r) => ({ value: r.id, label: `${r.name} — ${fmtMoney(r.defaultPrice)}` }))]}
              onChange={(v) => setRoomId(v === "" ? "" : Number(v))}
              ariaLabel="Phòng mới"
            />
            <label className="mt-3 flex items-center gap-2 text-sm text-[var(--ink-secondary)]">
              <input type="checkbox" checked={applyFollowing} onChange={(e) => setApplyFollowing(e.target.checked)} className="h-4 w-4 accent-[var(--accent-soft-ink)]" />
              Áp dụng cho các tuần sau (cùng buổi này)
            </label>
            <label className="mt-2 flex items-center gap-2 text-sm text-[var(--ink-secondary)]">
              <input type="checkbox" checked={alsoDefault} onChange={(e) => setAlsoDefault(e.target.checked)} className="h-4 w-4 accent-[var(--accent-soft-ink)]" />
              Đồng thời đổi phòng mặc định của lớp
            </label>
            <button type="button" className="btn-primary mt-3" disabled={busy || roomId === ""} onClick={doRoomChange}>
              {busy ? "Đang lưu…" : "Đổi phòng"}
            </button>

            <hr className="my-5 border-[var(--border-subtle)]" />

            <h3 className="mb-2 text-lg font-semibold text-[var(--ink-primary)]">Thay đổi buổi học</h3>
            <label className="label" htmlFor="modal-kind">Loại thay đổi</label>
            <Select
              value={kind}
              options={OVERRIDE_KINDS.map((k) => ({ value: k.value, label: k.label }))}
              onChange={(v) => setKind(String(v))}
              ariaLabel="Loại thay đổi"
            />
            <label className="label mt-3" htmlFor="modal-note">Ghi chú</label>
            <input id="modal-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lý do hủy / dạy thay / bù…" />
            <p className="mt-2 text-[13px] leading-[1.45] tabular-nums text-[var(--ink-muted)]">
              Thay đổi này chỉ áp dụng cho buổi đã chọn. Hủy buổi sau khi đã chấm
              điểm danh sẽ được cảnh báo (dấu đã chấm vẫn nằm trong bảng).
            </p>
            <button type="button" className="btn-primary mt-3" disabled={busy} onClick={doOverride}>
              {busy ? "Đang lưu…" : "Lưu thay đổi"}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}

function RoomRowsTable({ rows }: { rows: RoomRow[] }) {
  if (rows.length === 0) return <p className="text-[15px] text-[var(--ink-muted)]">Chưa có dữ liệu.</p>;
  return (
    <DataTable>
      <THead>
        <TR>
          <TH>Loại phòng</TH>
          <TH align="right">Số buổi</TH>
          <TH align="right">Tiền phòng</TH>
        </TR>
      </THead>
      <tbody>
        {rows.map((r, i) => (
          <TR key={i}>
            <TD className="whitespace-nowrap">{r.roomLabel ?? r.roomName ?? "—"}</TD>
            <TD align="right">{r.count ?? 0}</TD>
            <TD align="right">{fmtMoney(r.amount)}</TD>
          </TR>
        ))}
      </tbody>
    </DataTable>
  );
}

/** Một phần của bảng B5 (Tháng trước còn lại / Phát sinh trong tháng) theo mẫu hóa đơn TTĐT. */
function B5Section({ title, sec }: { title: string; sec?: B5SectionData }) {
  const rows = sec?.rows ?? [];
  return (
    <div>
      <h3 className="mb-1 text-[15px] font-medium text-[var(--ink-primary)]">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-[15px] text-[var(--ink-muted)]">Không có buổi nào trong phần này.</p>
      ) : (
        <DataTable>
          <THead>
            <TR>
              <TH>Nội dung</TH>
              <TH align="right">Tổng số phòng</TH>
              <TH align="right">Đơn giá (đ)</TH>
              <TH align="right">VAT</TH>
              <TH align="right">Thành tiền (Trước VAT)</TH>
              <TH align="right">Thành tiền (Sau VAT)</TH>
              <TH>Ghi chú</TH>
            </TR>
          </THead>
          <tbody>
            {rows.map((r, i) => (
              <TR key={r.key ?? i}>
                <TD className="font-medium whitespace-nowrap">{r.label ?? "—"}</TD>
                <TD align="right">{r.count ?? 0}</TD>
                <TD align="right">{r.unitPrice != null ? fmtMoney(r.unitPrice) : "—"}</TD>
                <TD align="right">
                  {(r.amountBeforeVat ?? 0) > 0 || r.unitPrice != null ? `${r.vatPercent ?? 8}%` : "—"}
                </TD>
                <TD align="right">{fmtMoney(r.amountBeforeVat)}</TD>
                <TD align="right">{fmtMoney(r.amountAfterVat)}</TD>
                <TD className="text-[13px] text-[var(--ink-muted)]"><span className="block max-w-[280px]">{r.note ?? ""}</span></TD>
              </TR>
            ))}
          </tbody>
          <tfoot>
            <TR className="font-semibold">
              <TD>Cộng</TD>
              <TD align="right">{""}</TD>
              <TD align="right">{""}</TD>
              <TD align="right">{""}</TD>
              <TD align="right">{fmtMoney(sec?.totalBeforeVat)}</TD>
              <TD align="right">{fmtMoney(sec?.totalAfterVat)}</TD>
              <TD>{""}</TD>
            </TR>
          </tfoot>
        </DataTable>
      )}
    </div>
  );
}

function GenericTable({
  title,
  rows,
  nameKeys,
}: {
  title: string;
  rows: Record<string, unknown>[];
  nameKeys: string[];
}) {
  return (
    <section className="soft-panel rounded-[22px] p-6">
      <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">{title}</h2>
      {rows.length === 0 ? (
        <EmptyState title="Chưa có dữ liệu." />
      ) : (
        <DataTable>
          <THead>
            <TR>
              <TH>{title.includes("giáo viên") ? "Giáo viên" : "Lớp"}</TH>
              <TH align="right">Số buổi</TH>
              <TH align="right">Buổi online</TH>
              <TH align="right">Tiền phòng</TH>
            </TR>
          </THead>
          <tbody>
            {rows.map((r, i) => (
              <TR key={i}>
                <TD className="font-medium whitespace-nowrap">{cellVal(r, nameKeys)}</TD>
                <TD align="right">
                  {numVal(r, ["count", "totalCount", "sessions", "sessionCount"]) ?? "—"}
                </TD>
                <TD align="right">
                  {numVal(r, ["onlineCount", "online", "onlineSessions"]) ?? 0}
                </TD>
                <TD align="right">
                  {fmtMoney(numVal(r, ["amount", "totalAmount", "roomCost", "totalBeforeVat"]))}
                </TD>
              </TR>
            ))}
          </tbody>
        </DataTable>
      )}
      <p className="mt-3 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
        Bảng theo giáo viên và theo lớp tính theo tháng dương lịch. Buổi online vẫn
        tính ở bảng theo giáo viên nhưng loại khỏi tiền phòng tháng.
      </p>
    </section>
  );
}
