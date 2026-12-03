"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export const dynamic = "force-dynamic";

function fmtMoney(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "0đ";
  return `${Math.round(n).toLocaleString("vi-VN")}đ`;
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

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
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

export default function AcceptancePage() {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<AcceptanceData | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<"grid" | "b1" | "b2" | "b3" | "b4" | "b5" | "orphans">("grid");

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

  const tabs: { id: typeof tab; label: string }[] = [
    { id: "grid", label: "Lưới theo tuần" },
    { id: "b1", label: "B1 — Theo giáo viên" },
    { id: "b2", label: "B2 — Theo lớp" },
    { id: "b3", label: "B3 — Theo tuần" },
    { id: "b4", label: "B4 — Tiền phòng tháng" },
    { id: "b5", label: "B5 — Hóa đơn chu kỳ" },
    { id: "orphans", label: `Ngoại lệ mồ côi${orphans.length ? ` (${orphans.length})` : ""}` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Nghiệm thu phòng</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Lưới tự sinh từ thời khóa biểu. Buổi đã hủy hiển thị mờ kèm “Đã hủy” và
            không tính vào tổng. Bấm vào một buổi để đổi phòng hoặc tạo ngoại lệ.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="label mb-0" htmlFor="acc-month">Tháng</label>
          <input
            id="acc-month"
            type="month"
            className="input w-auto"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div className="card border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}
      {msg && (
        <div className="card border-green-300 bg-green-50 p-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-300">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={tab === t.id ? "btn-primary" : "btn-ghost"}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && <p className="text-sm text-stone-500">Đang tải…</p>}

      {tab === "grid" && !loading && (
        <div className="space-y-6">
          {weeks.length === 0 && (
            <p className="text-sm text-stone-500">Không có buổi học nào trong tháng này.</p>
          )}
          {weeks.map((w) => (
            <div key={w.label} className="card overflow-x-auto p-4">
              <h2 className="mb-3 font-semibold">{w.label}</h2>
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr>
                    <th className="th w-40">Loại phòng + giá</th>
                    {w.days.map((d) => (
                      <th key={d.date} className="th text-center">
                        {fmtDay(d.date)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {roomRows.map((row) => (
                    <tr key={row.label}>
                      <td className="td font-medium">{row.label}</td>
                      {w.days.map((d) => {
                        const cellSessions = d.sessions.filter(
                          (s) => `${s.roomName} — ${fmtMoney(s.price)}` === row.label,
                        );
                        return (
                          <td key={d.date} className="td align-top">
                            {cellSessions.map((s) => (
                              <button
                                key={`${s.classSessionId}-${d.date}-${s.startTime}`}
                                type="button"
                                onClick={() => openSession(s, d.date)}
                                className={`mb-1 block w-full rounded-lg border p-2 text-left text-xs ${
                                  s.isCancelled
                                    ? "border-stone-200 bg-stone-100 text-stone-400 opacity-60 dark:border-stone-700 dark:bg-stone-800"
                                    : s.isOnline
                                      ? "border-brand-300 bg-brand-50 hover:bg-brand-100 dark:border-brand-700 dark:bg-brand-900 dark:hover:bg-brand-800"
                                      : "border-brand-200 bg-white hover:bg-brand-50 dark:border-brand-800 dark:bg-brand-900 dark:hover:bg-brand-800"
                                }`}
                              >
                                <span className="block font-semibold">
                                  {s.className}
                                  {s.isCancelled && " — Đã hủy"}
                                  {s.isOnline && " — Online"}
                                </span>
                                <span className="block">
                                  {s.teacherName ? `${s.teacherName} · ` : ""}
                                  {s.startTime}–{s.endTime}
                                </span>
                                <span className="block">Phòng: {s.roomName}</span>
                                {s.officeCovered && (
                                  <span className="block font-medium text-brand-700 dark:text-brand-300">
                                    Tính vào tiền văn phòng
                                  </span>
                                )}
                                {!s.isCancelled && <span className="block">{fmtMoney(s.price)}</span>}
                              </button>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-stone-500">
                Buổi hủy hiển thị mờ kèm “Đã hủy”, không tính vào tổng. Buổi online
                không tính tiền phòng. Buổi “Tính vào tiền văn phòng” được trừ vào
                tiền thuê văn phòng cố định 12.800.000đ/tháng.
              </p>
            </div>
          ))}

          {/* Sao chép tuần / chu kỳ */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="card p-4">
              <h2 className="mb-3 font-semibold">Sao chép tuần</h2>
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
            </div>
            <div className="card p-4">
              <h2 className="mb-3 font-semibold">Sao chép sang chu kỳ sau</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="from-cycle">Từ tháng</label>
                  <input id="from-cycle" type="month" className="input" value={fromCycle} onChange={(e) => setFromCycle(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="to-cycle">Sang tháng</label>
                  <input id="to-cycle" type="month" className="input" value={toCycle} onChange={(e) => setToCycle(e.target.value)} />
                </div>
              </div>
              <button type="button" className="btn-primary mt-3" disabled={busy || !fromCycle || !toCycle} onClick={doCopyCycle}>
                Sao chép chu kỳ
              </button>
            </div>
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
        <div className="card p-4">
          <h2 className="mb-3 font-semibold">B3 — Tổng phòng theo tuần</h2>
          <p className="mb-3 text-sm text-stone-500">
            Bao gồm dòng “Tuần tháng trước chưa nghiệm thu” (26 tháng trước → cuối
            tháng trước) nếu có.
          </p>
          {(data?.b3?.weeks ?? []).length === 0 && (
            <p className="text-sm text-stone-500">Chưa có dữ liệu B3.</p>
          )}
          {(data?.b3?.weeks ?? []).map((w) => (
            <div key={w.label} className="mb-4">
              <h3 className="mb-1 font-medium">{w.label}</h3>
              <RoomRowsTable rows={w.byRoom ?? []} />
            </div>
          ))}
        </div>
      )}

      {tab === "b4" && (
        <div className="card p-4">
          <h2 className="mb-3 font-semibold">B4 — Tiền phòng tháng dương lịch (VAT 10%)</h2>
          <div className="mb-3 grid gap-2 text-sm sm:grid-cols-4">
            <div><span className="label">Số buổi</span><p className="font-semibold">{data?.b4?.totalCount ?? 0}</p></div>
            <div><span className="label">Trước VAT</span><p className="font-semibold">{fmtMoney(data?.b4?.totalBeforeVat)}</p></div>
            <div><span className="label">VAT 10%</span><p className="font-semibold">{fmtMoney(data?.b4?.vat)}</p></div>
            <div><span className="label">Sau VAT</span><p className="font-semibold">{fmtMoney(data?.b4?.totalAfterVat)}</p></div>
          </div>
          <RoomRowsTable rows={data?.b4?.byRoom ?? []} />
          <p className="mt-2 text-xs text-stone-500">
            B4 tính theo tháng dương lịch (ngày 1 → cuối tháng), VAT 10%. Buổi học
            online loại khỏi B4.
          </p>
        </div>
      )}

      {tab === "b5" && (
        <div className="card p-4">
          <h2 className="mb-3 font-semibold">B5 — Hóa đơn nghiệm thu phòng (chu kỳ 26 → 25, VAT 8%)</h2>
          <div className="space-y-4">
            <B5Section title="Tháng trước còn lại (26 tháng trước → 25 tháng này — phần tháng trước)" sec={data?.b5?.prev} />
            <B5Section title="Phát sinh trong tháng" sec={data?.b5?.current} />
            <div>
              <h3 className="mb-1 font-medium">Tiền văn phòng cố định</h3>
              <p className="text-sm">
                Đã dùng {data?.b5?.office?.used ?? 0} buổi · Chưa dùng {data?.b5?.office?.unused ?? 0} buổi ·{" "}
                <span className="font-semibold">{fmtMoney(data?.b5?.office?.amount)}</span>{" "}
                (cố định 12.800.000đ/tháng dương lịch, không mang sang tháng sau)
              </p>
            </div>
            <div className="grid gap-2 border-t border-brand-200 pt-3 text-sm dark:border-brand-800 sm:grid-cols-3">
              <div><span className="label">Trước VAT</span><p className="font-semibold">{fmtMoney(data?.b5?.totalBeforeVat)}</p></div>
              <div><span className="label">VAT 8%</span><p className="font-semibold">{fmtMoney(data?.b5?.vat)}</p></div>
              <div><span className="label">Tổng sau VAT</span><p className="font-semibold">{fmtMoney(data?.b5?.totalAfterVat)}</p></div>
            </div>
          </div>
          <p className="mt-3 text-xs text-stone-500">
            Buổi văn phòng trong phần “Tháng trước còn lại” tính 0đ tiền phòng vì đã
            tính trong tiền thuê văn phòng cố định của tháng trước.
          </p>
        </div>
      )}

      {tab === "orphans" && (
        <div className="card p-4">
          <h2 className="mb-3 font-semibold">Ngoại lệ mồ côi (orphan overrides)</h2>
          <p className="mb-3 text-sm text-stone-500">
            Ngoại lệ gắn vào buổi (slot) đã không còn — thường do sửa lớp làm đổi id
            slot. Cần xóa hoặc tạo lại ngoại lệ cho buổi tương ứng.
          </p>
          {orphans.length === 0 ? (
            <p className="text-sm text-stone-500">Không có ngoại lệ mồ côi.</p>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className="th">Lớp</th>
                  <th className="th">Ngày</th>
                  <th className="th">Lý do</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {orphans.map((o) => (
                  <tr key={o.overrideId}>
                    <td className="td">{o.className}</td>
                    <td className="td">{o.date}</td>
                    <td className="td">{o.reason}</td>
                    <td className="td text-right">
                      <button type="button" className="btn-ghost" disabled={busy} onClick={() => doDeleteOverride(o.overrideId)}>
                        Xóa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Modal buổi */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="card max-h-[90vh] w-full max-w-lg overflow-y-auto p-5">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h2 className="font-bold">{selected.className}</h2>
                <p className="text-sm text-stone-500">
                  {selectedDate} · {selected.startTime}–{selected.endTime} · Phòng hiện tại: {selected.roomName}
                  {selected.teacherName ? ` · GV: ${selected.teacherName}` : ""}
                  {selected.isCancelled ? " · Đã hủy" : ""}
                </p>
              </div>
              <button type="button" className="btn-ghost" onClick={() => setSelected(null)}>Đóng</button>
            </div>

            <h3 className="mb-2 font-semibold">Đổi phòng buổi này</h3>
            <p className="mb-2 text-xs text-stone-500">
              Phạm vi: chỉ đổi phòng của buổi này, trừ khi tích chọn “áp dụng các tuần
              sau”. Muốn đổi luôn phòng mặc định của lớp thì tích thêm ô bên dưới.
            </p>
            <label className="label" htmlFor="modal-room">Phòng mới</label>
            <select
              id="modal-room"
              className="input"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value === "" ? "" : Number(e.target.value))}
            >
              <option value="">— Chọn phòng —</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} — {fmtMoney(r.defaultPrice)}
                </option>
              ))}
            </select>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={applyFollowing} onChange={(e) => setApplyFollowing(e.target.checked)} className="h-4 w-4 accent-brand-700" />
              Áp dụng cho các tuần sau (cùng buổi này)
            </label>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={alsoDefault} onChange={(e) => setAlsoDefault(e.target.checked)} className="h-4 w-4 accent-brand-700" />
              Đồng thời đổi phòng mặc định của lớp (giữ nguyên id slot)
            </label>
            <button type="button" className="btn-primary mt-3" disabled={busy || roomId === ""} onClick={doRoomChange}>
              {busy ? "Đang lưu…" : "Đổi phòng"}
            </button>

            <hr className="my-5 border-brand-200 dark:border-brand-800" />

            <h3 className="mb-2 font-semibold">Tạo ngoại lệ buổi</h3>
            <label className="label" htmlFor="modal-kind">Loại ngoại lệ</label>
            <select id="modal-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
              {OVERRIDE_KINDS.map((k) => (
                <option key={k.value} value={k.value}>{k.label}</option>
              ))}
            </select>
            <label className="label mt-3" htmlFor="modal-note">Ghi chú</label>
            <input id="modal-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lý do hủy / dạy thay / bù…" />
            <p className="mt-2 text-xs text-stone-500">
              Ngoại lệ luôn gắn với buổi này (classSessionId {selected.classSessionId}) —
              không tạo ngoại lệ mồ côi. Hủy buổi sau khi đã chấm điểm danh sẽ được
              cảnh báo (dấu đã chấm vẫn nằm trong bảng).
            </p>
            <button type="button" className="btn-primary mt-3" disabled={busy} onClick={doOverride}>
              {busy ? "Đang lưu…" : "Tạo ngoại lệ"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function RoomRowsTable({ rows }: { rows: RoomRow[] }) {
  if (rows.length === 0) return <p className="text-sm text-stone-500">Chưa có dữ liệu.</p>;
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th className="th">Loại phòng</th>
          <th className="th text-right">Số buổi</th>
          <th className="th text-right">Tiền phòng</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <td className="td">{r.roomLabel ?? r.roomName ?? "—"}</td>
            <td className="td text-right">{r.count ?? 0}</td>
            <td className="td text-right">{fmtMoney(r.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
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
      <h3 className="mb-1 font-medium">{title}</h3>
      <p className="mb-2 text-sm">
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
    <div className="card p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-stone-500">Chưa có dữ liệu.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className="th">{title.includes("giáo viên") ? "Giáo viên" : "Lớp"}</th>
                <th className="th text-right">Số buổi</th>
                <th className="th text-right">Buổi online</th>
                <th className="th text-right">Tiền phòng</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="td font-medium">{cellVal(r, nameKeys)}</td>
                  <td className="td text-right">
                    {numVal(r, ["count", "totalCount", "sessions", "sessionCount"]) ?? "—"}
                  </td>
                  <td className="td text-right">
                    {numVal(r, ["onlineCount", "online", "onlineSessions"]) ?? 0}
                  </td>
                  <td className="td text-right">
                    {fmtMoney(numVal(r, ["amount", "totalAmount", "roomCost", "totalBeforeVat"]))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-stone-500">
        B1/B2 tính theo tháng dương lịch. Buổi online vẫn tính ở B1 nhưng loại khỏi B4.
      </p>
    </div>
  );
}
