"use client";

import { useEffect, useState, type ReactNode } from "react";
import { apiFetch, ConfirmDialog, EmptyState, Menu, Modal, Spinner, toast } from "@/components/ui";
import {
  DataTable,
  formatVND,
  PageHeader,
  THead,
  TH,
  TR,
  TD,
} from "@/components/primitives";

export const dynamic = "force-dynamic";

type SettingsMap = Record<string, string>;
type Holiday = { id: number; date: string; name: string; classId: number | null };
type Room = { id: number; name: string; gridLabel: string; defaultPrice: number };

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
};

type Field = { key: string; label: string; hint?: string; suffix?: string };

const SECTIONS: { title: string; note?: string; fields: Field[] }[] = [
  {
    title: "Học phí và phí quản lý",
    note: "Đổi học phí mặc định chỉ áp dụng cho lớp mới tạo — các lớp đã có giữ nguyên học phí/buổi của lớp.",
    fields: [
      { key: "defaultTuition", label: "Học phí mặc định / buổi (đ)", hint: "Chỉ dùng làm mặc định khi tạo lớp mới." },
      { key: "mgmtFeeDefault", label: "Phí quản lý mặc định (%)", hint: "Áp cho lớp liên kết khi giáo viên chưa có tỉ lệ riêng." },
    ],
  },
  {
    title: "Thuế VAT",
    fields: [
      { key: "vatTeacher", label: "VAT tính cho giáo viên (%)", suffix: "%" },
      { key: "vatRoom", label: "VAT nghiệm thu phòng — B5 (%)", suffix: "%" },
      { key: "vatB4", label: "VAT tiền phòng — B4 (%)", suffix: "%" },
    ],
  },
  {
    title: "Lương",
    fields: [
      { key: "taSalary", label: "Lương trợ giảng / buổi (đ)" },
    ],
  },
  {
    title: "Chính sách hoàn phí",
    note: "Hoàn phí tính trên tiền đã đóng của tháng: trước buổi đầu tiên hoàn theo tỉ lệ đầu; đã học 1–2 buổi hoàn theo tỉ lệ giữa; từ 3 buổi trở lên hoàn theo tỉ lệ cuối.",
    fields: [
      { key: "refundBeforeFirst", label: "Hoàn trước buổi đầu tiên (%)", suffix: "%" },
      { key: "refundAfter12", label: "Hoàn khi đã học 1–2 buổi (%)", suffix: "%" },
      { key: "refundAfter3Plus", label: "Hoàn khi đã học từ 3 buổi (%)", suffix: "%" },
      { key: "refundThreshold1", label: "Ngưỡng buổi đầu (buổi)", hint: "0 = trước buổi đầu tiên." },
      { key: "refundThreshold2", label: "Ngưỡng buổi giữa (buổi)", hint: "2 = đã học 1–2 buổi thì áp tỉ lệ giữa." },
    ],
  },
  {
    title: "Văn phòng và chu kỳ chốt",
    fields: [
      { key: "officeRent", label: "Tiền thuê văn phòng / tháng (đ)", hint: "Cố định theo tháng dương lịch, không mang sang tháng sau." },
      { key: "officeSessionRate", label: "Suất tiền phòng văn phòng / buổi (đ)", hint: "Dùng để quy đổi số buổi văn phòng chưa dùng." },
      { key: "cycleDay", label: "Ngày chốt chu kỳ nghiệm thu phòng", hint: "Chu kỳ chạy từ ngày 26 tháng trước đến ngày này của tháng hiện tại." },
    ],
  },
];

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
    <section className="grid gap-4 border-b border-[var(--border-subtle)] py-8 first:pt-2 md:grid-cols-[35%_65%] md:gap-6">
      <div>
        <h2 className="text-sm font-medium text-[var(--ink-primary)]">{title}</h2>
        {note && (
          <p className="mt-1 text-[13px] leading-[1.45] text-[var(--ink-secondary)]">{note}</p>
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsMap>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [holDate, setHolDate] = useState("");
  const [holName, setHolName] = useState("");
  const [holClassId, setHolClassId] = useState("");
  const [holToDelete, setHolToDelete] = useState<Holiday | null>(null);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomModal, setRoomModal] = useState<{ mode: "create" | "edit"; room: Room } | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const [roomSaving, setRoomSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [s, h, r] = await Promise.all([
        apiFetch<SettingsMap>("/api/settings"),
        apiFetch<Holiday[]>("/api/holidays"),
        apiFetch<Room[]>("/api/rooms"),
      ]);
      setSettings({ ...DEFAULTS, ...s });
      setHolidays(h);
      setRooms(r);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không tải được cài đặt", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveSettings = async () => {
    setSaving(true);
    try {
      await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify({ settings }) });
      toast("Đã lưu cài đặt");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không lưu được cài đặt", "error");
    } finally {
      setSaving(false);
    }
  };

  const addHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiFetch<Holiday>("/api/holidays", {
        method: "POST",
        body: JSON.stringify({
          date: holDate,
          name: holName,
          classId: holClassId ? Number(holClassId) : null,
        }),
      });
      setHolidays((prev) => [...prev, created].sort((a, b) => a.date.localeCompare(b.date)));
      setHolDate("");
      setHolName("");
      setHolClassId("");
      toast("Đã thêm ngày nghỉ");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không thêm được ngày nghỉ", "error");
    }
  };

  const deleteHoliday = async () => {
    if (!holToDelete) return;
    try {
      await apiFetch(`/api/holidays/${holToDelete.id}`, { method: "DELETE" });
      setHolidays((prev) => prev.filter((h) => h.id !== holToDelete.id));
      toast("Đã xóa ngày nghỉ");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không xóa được ngày nghỉ", "error");
    } finally {
      setHolToDelete(null);
    }
  };

  const saveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModal) return;
    setRoomSaving(true);
    try {
      const body = {
        name: roomModal.room.name,
        gridLabel: roomModal.room.gridLabel,
        defaultPrice: roomModal.room.defaultPrice,
      };
      if (roomModal.mode === "create") {
        const created = await apiFetch<Room>("/api/rooms", { method: "POST", body: JSON.stringify(body) });
        setRooms((prev) => [...prev, created]);
        toast("Đã thêm phòng");
      } else {
        const updated = await apiFetch<Room>(`/api/rooms/${roomModal.room.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
        setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        toast("Đã lưu phòng");
      }
      setRoomModal(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không lưu được phòng", "error");
    } finally {
      setRoomSaving(false);
    }
  };

  const deleteRoom = async () => {
    if (!roomToDelete) return;
    try {
      await apiFetch(`/api/rooms/${roomToDelete.id}`, { method: "DELETE" });
      setRooms((prev) => prev.filter((r) => r.id !== roomToDelete.id));
      toast("Đã xóa phòng");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không xóa được phòng", "error");
    } finally {
      setRoomToDelete(null);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="max-w-[880px]">
      <PageHeader
        title="Cài đặt chung"
        actions={
          <button type="button" className="btn-primary" onClick={saveSettings} disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        }
      />

      {SECTIONS.map((sec) => (
        <SettingSection key={sec.title} title={sec.title} note={sec.note}>
          <div className="space-y-4">
            {sec.fields.map((f) => (
              <div key={f.key}>
                <label className="label" htmlFor={`set-${f.key}`}>
                  {f.label}
                </label>
                <input
                  id={`set-${f.key}`}
                  className="input"
                  inputMode="decimal"
                  value={settings[f.key] ?? ""}
                  onChange={(e) => setSettings({ ...settings, [f.key]: e.target.value })}
                />
                {f.hint && <p className="mt-1 text-[13px] text-[var(--ink-muted)]">{f.hint}</p>}
              </div>
            ))}
          </div>
        </SettingSection>
      ))}

      <p className="py-6 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
        Lương giáo viên theo buổi được đặt riêng trong hồ sơ từng nhân sự (mục Nhân
        sự bộ phận). Học phí/buổi của từng lớp được đặt trong trang lớp học; đổi
        học phí mặc định ở đây không làm đổi các lớp đã tạo.
      </p>

      {/* Ngày nghỉ chung */}
      <SettingSection
        title="Ngày nghỉ chung"
        note="Ngày nghỉ toàn trung tâm (lễ, Tết) áp cho mọi lớp: buổi hôm đó không tính học phí, không tính tiền phòng và không cho điểm danh. Để trống “Mã lớp” là nghỉ toàn trung tâm."
      >
        <form onSubmit={addHoliday} className="mb-4 flex flex-wrap items-end gap-2">
          <div>
            <label className="label" htmlFor="hol-date">Ngày *</label>
            <input id="hol-date" type="date" className="input" required value={holDate} onChange={(e) => setHolDate(e.target.value)} />
          </div>
          <div className="min-w-48 flex-1">
            <label className="label" htmlFor="hol-name">Tên ngày nghỉ *</label>
            <input id="hol-name" className="input" required value={holName} onChange={(e) => setHolName(e.target.value)} placeholder="VD: Nghỉ lễ 2/9" />
          </div>
          <div>
            <label className="label" htmlFor="hol-class">Mã lớp (nếu chỉ nghỉ 1 lớp)</label>
            <input id="hol-class" type="number" className="input w-40" value={holClassId} onChange={(e) => setHolClassId(e.target.value)} placeholder="Để trống = toàn trung tâm" />
          </div>
          <button type="submit" className="btn-ghost">Thêm ngày nghỉ</button>
        </form>
        {holidays.length === 0 ? (
          <EmptyState title="Chưa có ngày nghỉ nào." />
        ) : (
          <div className="card overflow-hidden">
          <DataTable>
            <THead>
              <TR>
                <TH>Ngày</TH>
                <TH>Tên ngày nghỉ</TH>
                <TH>Phạm vi</TH>
                <TH align="right">Thao tác</TH>
              </TR>
            </THead>
            <tbody>
              {holidays.map((h) => (
                <TR key={h.id}>
                  <TD className="tabular-nums">{h.date}</TD>
                  <TD>{h.name}</TD>
                  <TD>{h.classId == null ? "Toàn trung tâm" : `Lớp #${h.classId}`}</TD>
                  <TD align="right">
                    <div className="flex justify-end opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <Menu
                        ariaLabel="Thao tác ngày nghỉ"
                        items={[{ label: "Xóa", danger: true, onClick: () => setHolToDelete(h) }]}
                      >
                        •••
                      </Menu>
                    </div>
                  </TD>
                </TR>
              ))}
            </tbody>
          </DataTable>
          </div>
        )}
      </SettingSection>

      {/* Phòng học */}
      <SettingSection title="Danh sách phòng và giá">
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setRoomModal({ mode: "create", room: { id: 0, name: "", gridLabel: "", defaultPrice: 0 } })}
          >
            Thêm phòng
          </button>
        </div>
        {rooms.length === 0 ? (
          <EmptyState title="Chưa có phòng nào." />
        ) : (
          <div className="card overflow-hidden">
          <DataTable>
            <THead>
              <TR>
                <TH>Tên phòng</TH>
                <TH>Nhãn trên lưới</TH>
                <TH align="right">Giá mặc định / buổi</TH>
                <TH align="right">Thao tác</TH>
              </TR>
            </THead>
            <tbody>
              {rooms.map((r) => (
                <TR key={r.id}>
                  <TD className="font-medium">{r.name}</TD>
                  <TD>{r.gridLabel}</TD>
                  <TD align="right">{formatVND(r.defaultPrice)}</TD>
                  <TD align="right">
                    <div className="flex justify-end opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <Menu
                        ariaLabel="Thao tác phòng"
                        items={[
                          { label: "Sửa", onClick: () => setRoomModal({ mode: "edit", room: { ...r } }) },
                          { label: "Xóa", danger: true, onClick: () => setRoomToDelete(r) },
                        ]}
                      >
                        •••
                      </Menu>
                    </div>
                  </TD>
                </TR>
              ))}
            </tbody>
          </DataTable>
          </div>
        )}
      </SettingSection>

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
                required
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
        message={holToDelete ? `Xóa ngày nghỉ ${holToDelete.date} (${holToDelete.name})?` : ""}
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
