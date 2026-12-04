"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { EmptyState, Modal, Select } from "@/components/ui";
import {
  DataTable,
  formatVND,
  LedgerMetricStrip,
  PageHeader,
  SlidingTabs,
  TableSkeleton,
  TD,
  TH,
  THead,
  TR,
  VietnameseMonthPicker,
  type MonthValue,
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

interface AcceptanceData {
  month: string;
  weeks: AccWeek[];
  b1?: { byTeacher?: Record<string, unknown>[]; totals?: Record<string, unknown> };
  b2?: { byClass?: Record<string, unknown>[] };
  b3?: { weeks?: { label: string; byRoom: RoomRow[] }[] };
  b4?: { totalCount?: number; totalBeforeVat?: number; vat?: number; totalAfterVat?: number; byRoom?: RoomRow[] };
  b5?: {
    prev?: { count?: number; beforeVat?: number; afterVat?: number; rows?: RoomRow[] };
    current?: { count?: number; beforeVat?: number; afterVat?: number; rows?: RoomRow[] };
    office?: { used?: number; unused?: number; amount?: number };
    adjustments?: { id: number; month: string; amount: number; note: string }[];
    adjustmentTotal?: number;
    totalBeforeVat?: number;
    vat?: number;
    totalAfterVat?: number;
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
  const [data, setData] = useState<AcceptanceData | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<TabId>("grid");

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

  const load = useCallback(async (m: string) => {
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch(`/api/acceptance?month=${m}`, { credentials: "include" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Không tải được nghiệm thu phòng");
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được nghiệm thu phòng");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(month);
  }, [month, load]);

  useEffect(() => {
    fetch("/api/rooms", { credentials: "include" })
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setRooms(j.data);
      })
      .catch(() => {});
  }, []);

  async function postJson(url: string, body: unknown) {
    const res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || "Thao tác thất bại");
    return json;
  }

  async function refresh() {
    await load(month);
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
      setMsg("Đã tạo ngoại lệ buổi học.");
      setSelected(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tạo được ngoại lệ");
    } finally {
      setBusy(false);
    }
  }

  async function doDeleteOverride(id: number) {
    if (!confirm("Xóa ngoại lệ này?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/acceptance/override/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Không xóa được ngoại lệ");
      setMsg("Đã xóa ngoại lệ.");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xóa được ngoại lệ");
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
    const map = new Map<string, { label: string; price?: number }>();
    for (const w of weeks) {
      for (const d of w.days) {
        for (const s of d.sessions) {
          const key = `${s.roomName} — ${fmtMoney(s.price)}`;
          if (!map.has(key)) map.set(key, { label: key, price: s.price });
        }
      }
    }
    return [...map.values()];
  }, [weeks]);

  const orphans = data?.orphans ?? [];

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "grid", label: "Lưới theo tuần" },
    { id: "b1", label: "B1 — Theo giáo viên" },
    { id: "b2", label: "B2 — Theo lớp" },
    { id: "b3", label: "B3 — Theo tuần" },
    { id: "b4", label: "B4 — Tiền phòng tháng" },
    { id: "b5", label: "B5 — Hóa đơn chu kỳ" },
    { id: "orphans", label: "Ngoại lệ mồ côi", count: orphans.length || undefined },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nghiệm thu phòng"
        actions={<VietnameseMonthPicker value={monthValue} onChange={setMonthValue} />}
      />

      {error && (
        <div className="border-l-2 border-[var(--danger)] bg-[var(--bg-panel)] px-3 py-2 text-[15px] text-[var(--danger)]">
          {error}
        </div>
      )}
      {msg && (
        <div className="border-l-2 border-[var(--dot-positive)] bg-[var(--bg-panel)] px-3 py-2 text-[15px] text-[var(--ink-secondary)]">
          {msg}
        </div>
      )}

      <SlidingTabs tabs={tabs} activeId={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? (
        <TableSkeleton columns={[{ width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }]} rows={8} />
      ) : (
        <>
      {tab === "grid" && (
        <div className="space-y-6">
          {weeks.length === 0 && (
            <EmptyState title="Không có buổi học nào trong tháng này." />
          )}
          {weeks.map((w) => (
            <section key={w.label} className="card p-6">
              <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">{w.label}</h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-[15px] leading-[1.45] text-[var(--ink-primary)]">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)]">
                      <th className="sticky left-0 z-10 w-40 bg-[var(--bg-panel)] px-3 py-2.5 text-left text-xs font-medium text-[var(--ink-muted)]">
                        Loại phòng + giá
                      </th>
                      {w.days.map((d) => (
                        <th key={d.date} className="px-3 py-2.5 text-center text-xs font-medium tabular-nums text-[var(--ink-muted)]">
                          {fmtDay(d.date)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {roomRows.map((row) => (
                      <tr key={row.label} className="border-b border-[var(--border-subtle)]">
                        <td className="sticky left-0 z-10 bg-[var(--bg-panel)] px-3 py-3 align-top font-medium">{row.label}</td>
                        {w.days.map((d) => {
                          const cellSessions = d.sessions.filter(
                            (s) => `${s.roomName} — ${fmtMoney(s.price)}` === row.label,
                          );
                          return (
                            <td key={d.date} className="px-1.5 py-2 align-top">
                              {cellSessions.map((s) => (
                                <button
                                  key={`${s.classSessionId}-${d.date}-${s.startTime}`}
                                  type="button"
                                  onClick={() => openSession(s, d.date)}
                                  className={`mb-1 block w-full rounded-lg border p-2 text-left text-[13px] leading-[1.45] transition-all duration-150 ease-[cubic-bezier(0.2,0,0,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] ${
                                    s.isCancelled
                                      ? "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] opacity-70"
                                      : "border-[var(--border-default)] bg-[var(--bg-panel)] text-[var(--ink-primary)] hover:bg-[var(--bg-panel-hover)]"
                                  }`}
                                >
                                  <span className="block font-semibold">
                                    {s.className}
                                    {s.isCancelled && " — Đã hủy"}
                                    {s.isOnline && " — Online"}
                                  </span>
                                  <span className="block tabular-nums">
                                    {s.teacherName ? `${s.teacherName} · ` : ""}
                                    {s.startTime}–{s.endTime}
                                  </span>
                                  <span className="block">Phòng: {s.roomName}</span>
                                  {s.officeCovered && (
                                    <span className="block font-medium text-[var(--ink-secondary)]">
                                      Tính vào tiền văn phòng
                                    </span>
                                  )}
                                  {!s.isCancelled && <span className="block tabular-nums">{fmtMoney(s.price)}</span>}
                                </button>
                              ))}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
                Buổi hủy hiển thị mờ kèm “Đã hủy”, không tính vào tổng. Buổi online
                không tính tiền phòng. Buổi “Tính vào tiền văn phòng” được trừ vào
                tiền thuê văn phòng cố định 12.800.000đ/tháng.
              </p>
            </section>
          ))}

          {/* Sao chép tuần / chu kỳ */}
          <div className="card grid gap-8 p-6 md:grid-cols-2">
            <section>
              <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">Sao chép tuần</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="from-week">Từ tuần bắt đầu ngày</label>
                  <input id="from-week" type="date" className="input" value={fromWeek} onChange={(e) => setFromWeek(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="to-week">Sang tuần bắt đầu ngày</label>
                  <input id="to-week" type="date" className="input" value={toWeek} onChange={(e) => setToWeek(e.target.value)} />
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
                  <VietnameseMonthPicker
                    value={fromCycle ? monthStrToValue(fromCycle) : monthValue}
                    onChange={(v) => setFromCycle(valueToMonthStr(v))}
                  />
                </div>
                <div>
                  <label className="label" id="to-cycle-label">Sang tháng</label>
                  <VietnameseMonthPicker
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
          title="B1 — Buổi theo giáo viên"
          rows={(data?.b1?.byTeacher ?? []) as Record<string, unknown>[]}
          nameKeys={["staffName", "teacherName", "name"]}
        />
      )}

      {tab === "b2" && (
        <GenericTable
          title="B2 — Buổi theo lớp"
          rows={(data?.b2?.byClass ?? []) as Record<string, unknown>[]}
          nameKeys={["className", "name"]}
        />
      )}

      {tab === "b3" && (
        <section className="card p-6">
          <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">B3 — Tổng phòng theo tuần</h2>
          <p className="mb-3 text-[15px] leading-[1.45] text-[var(--ink-secondary)]">
            Bao gồm dòng “Tuần tháng trước chưa nghiệm thu” (26 tháng trước → cuối
            tháng trước) nếu có.
          </p>
          {(data?.b3?.weeks ?? []).length === 0 && (
            <EmptyState title="Chưa có dữ liệu B3." />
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
        <section className="card p-6">
          <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">B4 — Tiền phòng tháng dương lịch (VAT 10%)</h2>
          <div className="mb-4">
            <LedgerMetricStrip
              items={[
                { label: "Số buổi", value: String(data?.b4?.totalCount ?? 0) },
                { label: "Trước VAT", value: fmtMoney(data?.b4?.totalBeforeVat) },
                { label: "VAT 10%", value: fmtMoney(data?.b4?.vat) },
                { label: "Sau VAT", value: fmtMoney(data?.b4?.totalAfterVat) },
              ]}
            />
          </div>
          <RoomRowsTable rows={data?.b4?.byRoom ?? []} />
          <p className="mt-3 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
            B4 tính theo tháng dương lịch (ngày 1 → cuối tháng), VAT 10%. Buổi học
            online loại khỏi B4.
          </p>
        </section>
      )}

      {tab === "b5" && (
        <section className="card p-6">
          <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">B5 — Hóa đơn nghiệm thu phòng (chu kỳ 26 → 25, VAT 8%)</h2>
          <div className="space-y-4">
            <B5Section title="Tháng trước còn lại (26 tháng trước → 25 tháng này — phần tháng trước)" sec={data?.b5?.prev} />
            <B5Section title="Phát sinh trong tháng" sec={data?.b5?.current} />
            <div>
              <h3 className="mb-1 text-[15px] font-medium text-[var(--ink-primary)]">Tiền văn phòng cố định</h3>
              <p className="text-[15px] leading-[1.45] tabular-nums text-[var(--ink-secondary)]">
                Đã dùng {data?.b5?.office?.used ?? 0} buổi · Chưa dùng {data?.b5?.office?.unused ?? 0} buổi ·{" "}
                <span className="font-semibold text-[var(--ink-primary)]">{fmtMoney(data?.b5?.office?.amount)}</span>{" "}
                (cố định 12.800.000đ/tháng dương lịch, không mang sang tháng sau)
              </p>
            </div>
            {(data?.b5?.adjustments?.length ?? 0) > 0 && (
              <div>
                <h3 className="mb-1 text-[15px] font-medium text-[var(--ink-primary)]">Điều chỉnh nghiệm thu</h3>
                {(data?.b5?.adjustments ?? []).map((a) => (
                  <p key={a.id} className="text-[15px] leading-[1.45] tabular-nums text-[var(--ink-secondary)]">
                    {a.note || "Điều chỉnh"} ·{" "}
                    <span className="font-semibold text-[var(--ink-primary)]">{fmtMoney(a.amount)}</span>
                  </p>
                ))}
                <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
                  Cộng vào tổng trước VAT của B5 (chịu VAT 8%).
                </p>
              </div>
            )}
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <LedgerMetricStrip
                items={[
                  { label: "Trước VAT", value: fmtMoney(data?.b5?.totalBeforeVat) },
                  { label: "VAT 8%", value: fmtMoney(data?.b5?.vat) },
                  { label: "Tổng sau VAT", value: fmtMoney(data?.b5?.totalAfterVat) },
                ]}
              />
            </div>
          </div>
          <p className="mt-3 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
            Buổi văn phòng trong phần “Tháng trước còn lại” tính 0đ tiền phòng vì đã
            tính trong tiền thuê văn phòng cố định của tháng trước.
          </p>
        </section>
      )}

      {tab === "orphans" && (
        <section className="card p-6">
          <h2 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">Ngoại lệ mồ côi</h2>
          <p className="mb-3 text-[15px] leading-[1.45] text-[var(--ink-secondary)]">
            Ngoại lệ gắn vào buổi học đã không còn — thường do sửa lớp làm đổi mã
            buổi. Cần xóa hoặc tạo lại ngoại lệ cho buổi tương ứng.
          </p>
          {orphans.length === 0 ? (
            <EmptyState title="Không có ngoại lệ mồ côi." />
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
                    <TD>{o.className}</TD>
                    <TD className="tabular-nums">{o.date}</TD>
                    <TD>{o.reason}</TD>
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
              <input type="checkbox" checked={applyFollowing} onChange={(e) => setApplyFollowing(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              Áp dụng cho các tuần sau (cùng buổi này)
            </label>
            <label className="mt-2 flex items-center gap-2 text-sm text-[var(--ink-secondary)]">
              <input type="checkbox" checked={alsoDefault} onChange={(e) => setAlsoDefault(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              Đồng thời đổi phòng mặc định của lớp (giữ nguyên mã buổi học)
            </label>
            <button type="button" className="btn-primary mt-3" disabled={busy || roomId === ""} onClick={doRoomChange}>
              {busy ? "Đang lưu…" : "Đổi phòng"}
            </button>

            <hr className="my-5 border-[var(--border-subtle)]" />

            <h3 className="mb-2 text-lg font-semibold text-[var(--ink-primary)]">Tạo ngoại lệ buổi</h3>
            <label className="label" htmlFor="modal-kind">Loại ngoại lệ</label>
            <Select
              value={kind}
              options={OVERRIDE_KINDS.map((k) => ({ value: k.value, label: k.label }))}
              onChange={(v) => setKind(String(v))}
              ariaLabel="Loại ngoại lệ"
            />
            <label className="label mt-3" htmlFor="modal-note">Ghi chú</label>
            <input id="modal-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lý do hủy / dạy thay / bù…" />
            <p className="mt-2 text-[13px] leading-[1.45] tabular-nums text-[var(--ink-muted)]">
              Ngoại lệ luôn gắn với buổi này (mã buổi học {selected.classSessionId}) —
              không tạo ngoại lệ mồ côi. Hủy buổi sau khi đã chấm điểm danh sẽ được
              cảnh báo (dấu đã chấm vẫn nằm trong bảng).
            </p>
            <button type="button" className="btn-primary mt-3" disabled={busy} onClick={doOverride}>
              {busy ? "Đang lưu…" : "Tạo ngoại lệ"}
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
            <TD>{r.roomLabel ?? r.roomName ?? "—"}</TD>
            <TD align="right">{r.count ?? 0}</TD>
            <TD align="right">{fmtMoney(r.amount)}</TD>
          </TR>
        ))}
      </tbody>
    </DataTable>
  );
}

function B5Section({
  title,
  sec,
}: {
  title: string;
  sec?: { count?: number; beforeVat?: number; afterVat?: number; rows?: RoomRow[] };
}) {
  return (
    <div>
      <h3 className="mb-1 text-[15px] font-medium text-[var(--ink-primary)]">{title}</h3>
      <p className="mb-2 text-[15px] leading-[1.45] tabular-nums text-[var(--ink-secondary)]">
        {sec?.count ?? 0} buổi · Trước VAT {fmtMoney(sec?.beforeVat)} · Sau VAT {fmtMoney(sec?.afterVat)}
      </p>
      <RoomRowsTable rows={sec?.rows ?? []} />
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
    <section className="card p-6">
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
                <TD className="font-medium">{cellVal(r, nameKeys)}</TD>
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
        B1/B2 tính theo tháng dương lịch. Buổi online vẫn tính ở B1 nhưng loại khỏi B4.
      </p>
    </section>
  );
}
