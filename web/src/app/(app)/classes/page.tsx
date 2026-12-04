"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, Select } from "@/components/ui";
import { DataTable, TableSkeleton, THead, TR, TH, TD } from "@/components/primitives";
import { formatVND } from "@/components/ui/format";
import ClassForm, { type ClassListItem } from "./ClassForm";

export const dynamic = "force-dynamic";

const WD_FULL = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
const weekdayName = (d: number) => WD_FULL[d % 7] ?? "";

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}
function curMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

type SearchStudent = {
  id: number;
  code: string;
  name: string;
  classNames: string[];
  totalDebt: number;
};
type UnmatchedItem = {
  id: number;
  studentName: string;
  className: string;
  date: string;
  amount: number;
  method: string;
  note: string;
  resolved: boolean;
};
type StudentOption = { id: number; name: string; code: string };
type StudentDetail = {
  enrollments: { id: number; className: string; status: string; balance: number }[];
};
type Room = { id: number; name: string; defaultPrice: number };
type Staff = { id: number; name: string; role: string };

export default function ClassesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const classesQ = useQuery({
    queryKey: ["classes"],
    queryFn: () => apiFetch<ClassListItem[]>("/api/classes"),
    placeholderData: keepPreviousData,
  });
  const staffQ = useQuery({
    queryKey: ["staff"],
    queryFn: () => apiFetch<Staff[]>("/api/staff").catch(() => [] as Staff[]),
    placeholderData: keepPreviousData,
  });
  const roomsQ = useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<Room[]>("/api/rooms").catch(() => [] as Room[]),
    placeholderData: keepPreviousData,
  });
  const unmatchedQ = useQuery({
    queryKey: ["unmatched"],
    queryFn: () => apiFetch<{ items: UnmatchedItem[] }>("/api/unmatched"),
    placeholderData: keepPreviousData,
  });
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const studentsQ = useQuery({
    queryKey: ["liststudents", search],
    queryFn: () => apiFetch<SearchStudent[]>(`/api/students?q=${encodeURIComponent(search)}`),
    enabled: search.trim().length >= 2,
    placeholderData: keepPreviousData,
  });
  const [resolveTarget, setResolveTarget] = useState<number | null>(null);
  const [resolveEnrollment, setResolveEnrollment] = useState("");
  const studentsAllQ = useQuery({
    queryKey: ["liststudents", "resolve"],
    queryFn: () => apiFetch<StudentOption[]>("/api/students"),
    enabled: resolveTarget != null,
  });
  const enrollmentsQ = useQuery({
    queryKey: ["student-for-resolve", resolveEnrollment],
    queryFn: () => apiFetch<StudentDetail>(`/api/students/${resolveEnrollment}?throughMonth=${curMonth()}`),
    enabled: resolveTarget != null && resolveEnrollment !== "",
  });

  const resolveMut = useMutation({
    mutationFn: (args: { id: number; enrollmentId: number }) =>
      apiFetch("/api/unmatched", { method: "POST", body: JSON.stringify(args) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["unmatched"] });
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      setResolveTarget(null);
    },
  });
  const deleteUnmatchedMut = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/unmatched/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["unmatched"] }),
  });

  const classes = classesQ.data ?? [];
  const unmatched = (unmatchedQ.data?.items ?? []).filter((i) => !i.resolved);

  return (
    <div className="space-y-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold text-[var(--ink-primary)]">Lớp học</h1>
        <span className="text-sm text-[var(--ink-muted)]">{classes.length} lớp</span>
        <div className="ml-auto flex gap-2">
          <input
            aria-label="Tìm học sinh"
            placeholder="Tìm học sinh theo tên, mã, SĐT…"
            className="input w-56"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="btn-primary" onClick={() => setShowForm(true)}>
            + Thêm lớp
          </button>
        </div>
      </div>

      {search.trim().length >= 2 && (
        <div className="card p-4">
          <p className="mb-2 text-sm font-medium text-[var(--ink-primary)]">
            Kết quả tìm học sinh ({studentsQ.data?.length ?? 0})
          </p>
          {studentsQ.isPending && <p className="text-sm text-[var(--ink-muted)]">Đang tìm…</p>}
          <ul className="divide-y divide-[var(--border-subtle)]">
            {(studentsQ.data ?? []).map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="flex w-full flex-wrap items-baseline gap-x-3 py-2 text-left"
                  onClick={() => router.push(`/students/${s.id}`)}
                >
                  <span className="font-medium whitespace-nowrap text-[var(--accent-soft-ink)]">{s.name}</span>
                  <span className="whitespace-nowrap text-xs text-[var(--ink-muted)]">{s.code}</span>
                  <span className="text-xs text-[var(--ink-muted)]">{(s.classNames ?? []).join(", ")}</span>
                  {s.totalDebt > 0 && (
                    <span className="text-xs font-medium text-[var(--danger)]">Còn nợ {formatVND(s.totalDebt)}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card overflow-hidden">
        {classesQ.isPending ? (
          <TableSkeleton
            columns={[{ width: "w-1/4" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-16" }, { width: "w-24" }]}
            rows={8}
          />
        ) : classes.length === 0 ? (
          <p className="p-4 text-sm text-[var(--ink-muted)]">Chưa có lớp nào. Bấm “+ Thêm lớp” để tạo lớp đầu tiên.</p>
        ) : (
          <DataTable>
            <THead>
              <TR>
                <TH>Tên lớp</TH>
                <TH>Loại hình</TH>
                <TH>Giáo viên</TH>
                <TH>Trợ giảng</TH>
                <TH align="right">Sĩ số</TH>
              </TR>
            </THead>
            <tbody>
              {classes.map((c) => (
                <TR key={c.id} onClick={() => router.push(`/classes/${c.id}`)} className="cursor-pointer">
                  <TD>
                    <span className="font-medium whitespace-nowrap text-[var(--accent-soft-ink)]">{c.name}</span>
                    <span className="block text-xs text-[var(--ink-muted)]">
                      {(c.slots || [])
                        .map((s) => `${weekdayName(s.weekday)} ${s.startTime}–${s.endTime}`)
                        .join("; ")}
                    </span>
                  </TD>
                  <TD>
                    <span
                      className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${
                        c.type === "Tự mở"
                          ? "bg-[var(--badge-open-bg)] text-[var(--badge-open-text)]"
                          : "bg-[var(--badge-linked-bg)] text-[var(--badge-linked-text)]"
                      }`}
                    >
                      {c.type === "Tự mở" ? "Tự mở" : "Liên kết"}
                    </span>
                  </TD>
                  <TD>
                    {(c.teachers || []).filter((t) => t.role !== "Trợ giảng").map((t) => (
                      <span key={t.staffName} className="block whitespace-nowrap">{t.staffName}</span>
                    ))}
                    {(c.teachers || []).filter((t) => t.role !== "Trợ giảng").length === 0 && "—"}
                  </TD>
                  <TD>
                    {(c.teachers || []).filter((t) => t.role === "Trợ giảng").map((t) => (
                      <span key={t.staffName} className="block whitespace-nowrap">{t.staffName}</span>
                    ))}
                    {(c.teachers || []).filter((t) => t.role === "Trợ giảng").length === 0 && "—"}
                  </TD>
                  <TD align="right" className="tabular-nums">
                    {c.studentCount}
                  </TD>
                </TR>
              ))}
            </tbody>
          </DataTable>
        )}
      </div>

      {unmatched.length > 0 && (
        <div>
          <h2 className="mb-2 text-[15px] font-semibold text-[var(--ink-primary)]">
            Khoản đóng chưa khớp học sinh ({unmatched.length})
          </h2>
          <div className="card overflow-hidden border-[#C79A3B]">
            <DataTable>
              <THead>
                <TR>
                  <TH>Tên trong chứng từ</TH>
                  <TH>Lớp</TH>
                  <TH>Ngày đóng</TH>
                  <TH align="right">Số tiền</TH>
                  <TH>Ghi chú</TH>
                  <TH>{""}</TH>
                </TR>
              </THead>
              <tbody>
                {unmatched.map((u) => (
                  <TR key={u.id}>
                    <TD className="font-medium whitespace-nowrap">{u.studentName}</TD>
                    <TD className="whitespace-nowrap">{u.className}</TD>
                    <TD className="whitespace-nowrap">{fmtDate(u.date)}</TD>
                    <TD align="right" className="tabular-nums">
                      {formatVND(u.amount)}
                    </TD>
                    <TD className="text-[var(--ink-muted)]"><span className="block max-w-[300px]">{u.note}</span></TD>
                    <TD align="right" className="whitespace-nowrap">
                      <button
                        type="button"
                        className="mr-2 text-sm text-[var(--accent-soft-ink)]"
                        onClick={() => {
                          setResolveTarget(u.id);
                          setResolveEnrollment("");
                        }}
                      >
                        Gán cho học sinh
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa khoản chưa khớp ${u.id}`}
                        className="text-sm text-[var(--danger)]"
                        onClick={() => deleteUnmatchedMut.mutate(u.id)}
                      >
                        Xóa
                      </button>
                    </TD>
                  </TR>
                ))}
              </tbody>
            </DataTable>
          </div>
        </div>
      )}

      {showForm && (
        <ClassForm
          initial={null}
          staffList={staffQ.data ?? []}
          rooms={roomsQ.data ?? []}
          onClose={() => setShowForm(false)}
        />
      )}

      {resolveTarget != null && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onClick={() => setResolveTarget(null)}
        >
          <div
            className="soft-panel my-8 w-full max-w-lg rounded-[22px] p-5"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Gán khoản đóng cho học sinh"
          >
            <h2 className="mb-3 text-[18px] font-semibold text-[var(--ink-primary)]">Gán khoản đóng cho học sinh</h2>
            <label className="label">Học sinh</label>
            <Select
              value={resolveEnrollment}
              options={[
                { value: "", label: "— Chọn học sinh —" },
                ...(studentsAllQ.data ?? []).map((s) => ({ value: String(s.id), label: `${s.name} (${s.code})` })),
              ]}
              onChange={(v) => setResolveEnrollment(String(v))}
              ariaLabel="Chọn học sinh để gán khoản đóng"
              className="mb-3 w-full"
            />
            {enrollmentsQ.data && (
              <div className="space-y-2">
                {enrollmentsQ.data.enrollments.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    className="block w-full rounded-[16px] border border-[var(--border-subtle)] px-3 py-2 text-left text-sm"
                    onClick={() => resolveMut.mutate({ id: resolveTarget, enrollmentId: e.id })}
                  >
                    Gán vào lớp <b>{e.className}</b> — còn nợ {formatVND(Math.max(0, -e.balance))}
                  </button>
                ))}
                {enrollmentsQ.data.enrollments.length === 0 && (
                  <p className="text-sm text-[var(--ink-muted)]">Học sinh này chưa ghi danh lớp nào.</p>
                )}
              </div>
            )}
            <div className="mt-4 flex justify-end">
              <button type="button" className="btn-ghost" onClick={() => setResolveTarget(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
