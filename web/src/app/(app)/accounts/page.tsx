"use client";

import { useEffect, useMemo, useState } from "react";
import { apiFetch, ConfirmDialog, Modal, Spinner, toast } from "@/components/ui";

export const dynamic = "force-dynamic";

/* Quyền theo tab (API_CONTRACT.md). Admin có đủ 10 quyền. */
const PERMISSIONS: { key: string; label: string }[] = [
  { key: "classes", label: "Quản lý lớp học" },
  { key: "tuitionStats", label: "Thống kê học phí" },
  { key: "attendance", label: "Điểm danh học sinh" },
  { key: "acceptance", label: "Nghiệm thu phòng" },
  { key: "staff", label: "Nhân sự bộ phận" },
  { key: "staffAttendance", label: "Quản lý chấm công" },
  { key: "report", label: "Báo cáo" },
  { key: "settlement", label: "Đối soát lớp liên kết" },
  { key: "settings", label: "Cài đặt chung" },
  { key: "accounts", label: "Quản lý tài khoản" },
];

type Account = {
  id: number;
  username: string;
  staffId: number | null;
  staffName?: string | null;
  permissions: string[];
};
type StaffLite = { id: number; name: string };
type Me = { id: number; username: string; staffId: number | null; permissions: string[] };

type AccountForm = {
  username: string;
  password: string;
  staffId: string; // "" = không gắn nhân sự (admin)
  permissions: string[];
};

const EMPTY_FORM: AccountForm = { username: "", password: "", staffId: "", permissions: [] };

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [staffList, setStaffList] = useState<StaffLite[]>([]);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState<{ mode: "create" | "edit"; account: Account | null; form: AccountForm } | null>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resetTarget, setResetTarget] = useState<Account | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [changingPw, setChangingPw] = useState(false);

  const staffNameById = useMemo(() => {
    const map = new Map<number, string>();
    staffList.forEach((s) => map.set(s.id, s.name));
    return map;
  }, [staffList]);

  const load = async () => {
    setLoading(true);
    try {
      const [accs, staff, meData] = await Promise.all([
        apiFetch<Account[]>("/api/accounts"),
        apiFetch<StaffLite[]>("/api/staff"),
        apiFetch<{ user: Me }>("/api/auth/me").then((d) => d.user),
      ]);
      setAccounts(accs);
      setStaffList(staff);
      setMe(meData);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không tải được danh sách tài khoản", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const togglePerm = (key: string) => {
    if (!modal) return;
    const perms = modal.form.permissions.includes(key)
      ? modal.form.permissions.filter((p) => p !== key)
      : [...modal.form.permissions, key];
    setModal({ ...modal, form: { ...modal.form, permissions: perms } });
  };

  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        username: modal.form.username,
        staffId: modal.form.staffId ? Number(modal.form.staffId) : null,
        permissions: modal.form.permissions,
      };
      if (modal.mode === "create") {
        body.password = modal.form.password;
        await apiFetch("/api/accounts", { method: "POST", body: JSON.stringify(body) });
        toast("Đã tạo tài khoản");
      } else if (modal.account) {
        await apiFetch(`/api/accounts/${modal.account.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
        toast("Đã lưu tài khoản");
      }
      setModal(null);
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không lưu được tài khoản", "error");
    } finally {
      setSaving(false);
    }
  };

  const deleteAccount = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/accounts/${toDelete.id}`, { method: "DELETE" });
      toast("Đã xóa tài khoản");
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không xóa được tài khoản", "error");
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  const resetPw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetPassword.length < 8) {
      toast("Mật khẩu mới tối thiểu 8 ký tự", "error");
      return;
    }
    setResetting(true);
    try {
      await apiFetch(`/api/accounts/${resetTarget.id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword: resetPassword }),
      });
      toast(`Đã đặt lại mật khẩu cho ${resetTarget.username}`);
      setResetTarget(null);
      setResetPassword("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không đặt lại được mật khẩu", "error");
    } finally {
      setResetting(false);
    }
  };

  const changeMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 8) {
      toast("Mật khẩu mới tối thiểu 8 ký tự", "error");
      return;
    }
    setChangingPw(true);
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      toast("Đã đổi mật khẩu của bạn");
      setCurrentPw("");
      setNewPw("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không đổi được mật khẩu", "error");
    } finally {
      setChangingPw(false);
    }
  };

  if (loading) return <Spinner label="Đang tải danh sách tài khoản..." />;

  // Chỉ tài khoản admin (không gắn nhân sự) mới tự đổi được mật khẩu của mình.
  const canChangeOwnPassword = me !== null && me.staffId === null;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Quản lý tài khoản</h1>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setModal({ mode: "create", account: null, form: EMPTY_FORM })}
        >
          Tạo tài khoản
        </button>
      </div>

      <p className="mb-4 text-sm text-stone-500 dark:text-stone-400">
        Mỗi tài khoản gắn với một nhân sự (hoặc không gắn — tài khoản quản trị) và
        chỉ thấy các mục đã được tick quyền. Tài khoản gắn nhân sự không tự đổi
        được mật khẩu: chỉ quản trị viên đặt lại mật khẩu cho họ tại đây.
      </p>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead>
            <tr>
              <th className="th">Tên đăng nhập</th>
              <th className="th">Nhân sự gắn kèm</th>
              <th className="th">Quyền theo tab</th>
              <th className="th" />
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id} className="hover:bg-brand-50 dark:hover:bg-brand-800/50">
                <td className="td font-medium">{a.username}</td>
                <td className="td">
                  {a.staffId == null
                    ? "— (quản trị)"
                    : a.staffName || staffNameById.get(a.staffId) || `Nhân sự #${a.staffId}`}
                </td>
                <td className="td">
                  <div className="flex flex-wrap gap-1">
                    {a.permissions.length === 0 && <span className="text-stone-400">Không có quyền</span>}
                    {a.permissions.map((p) => (
                      <span key={p} className="rounded-full bg-brand-100 px-2 py-0.5 text-xs dark:bg-brand-800">
                        {PERMISSIONS.find((x) => x.key === p)?.label || p}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="td whitespace-nowrap text-right">
                  <button
                    type="button"
                    className="mr-3 text-sm text-brand-700 hover:underline dark:text-brand-300"
                    onClick={() =>
                      setModal({
                        mode: "edit",
                        account: a,
                        form: {
                          username: a.username,
                          password: "",
                          staffId: a.staffId != null ? String(a.staffId) : "",
                          permissions: [...a.permissions],
                        },
                      })
                    }
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    className="mr-3 text-sm text-brand-700 hover:underline dark:text-brand-300"
                    onClick={() => setResetTarget(a)}
                  >
                    Đặt lại mật khẩu
                  </button>
                  <button
                    type="button"
                    className="text-sm text-red-700 hover:underline dark:text-red-400"
                    onClick={() => setToDelete(a)}
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {accounts.length === 0 && (
          <p className="p-4 text-sm text-stone-500">Chưa có tài khoản nào.</p>
        )}
      </div>

      {/* Đổi mật khẩu của chính mình — chỉ admin (không gắn nhân sự) */}
      {canChangeOwnPassword && (
        <section className="card mt-6 max-w-xl p-5">
          <h2 className="mb-1 text-base font-semibold">Đổi mật khẩu của tôi</h2>
          <p className="mb-3 text-xs text-stone-500 dark:text-stone-400">
            Chỉ tài khoản quản trị mới tự đổi được mật khẩu của mình tại đây.
          </p>
          <form onSubmit={changeMyPassword} className="space-y-3">
            <div>
              <label className="label" htmlFor="cur-pw">Mật khẩu hiện tại *</label>
              <input id="cur-pw" type="password" className="input" required value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} autoComplete="current-password" />
            </div>
            <div>
              <label className="label" htmlFor="new-pw">Mật khẩu mới (tối thiểu 8 ký tự) *</label>
              <input id="new-pw" type="password" className="input" required minLength={8} value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" />
            </div>
            <button type="submit" className="btn-primary" disabled={changingPw}>
              {changingPw ? "Đang đổi..." : "Đổi mật khẩu"}
            </button>
          </form>
        </section>
      )}

      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={modal?.mode === "edit" ? "Sửa tài khoản" : "Tạo tài khoản"}
      >
        {modal && (
          <form onSubmit={saveAccount} className="space-y-4">
            <div>
              <label className="label" htmlFor="acc-username">Tên đăng nhập *</label>
              <input
                id="acc-username"
                className="input"
                required
                value={modal.form.username}
                onChange={(e) => setModal({ ...modal, form: { ...modal.form, username: e.target.value } })}
              />
            </div>
            {modal.mode === "create" && (
              <div>
                <label className="label" htmlFor="acc-password">Mật khẩu (tối thiểu 8 ký tự) *</label>
                <input
                  id="acc-password"
                  type="password"
                  className="input"
                  required
                  minLength={8}
                  value={modal.form.password}
                  onChange={(e) => setModal({ ...modal, form: { ...modal.form, password: e.target.value } })}
                  autoComplete="new-password"
                />
              </div>
            )}
            <div>
              <label className="label" htmlFor="acc-staff">Nhân sự gắn kèm</label>
              <select
                id="acc-staff"
                className="input"
                value={modal.form.staffId}
                onChange={(e) => setModal({ ...modal, form: { ...modal.form, staffId: e.target.value } })}
              >
                <option value="">— Không gắn (tài khoản quản trị) —</option>
                {staffList.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                Tài khoản gắn nhân sự sẽ bị giới hạn phạm vi (chỉ lớp của người đó)
                ở những mục không có quyền quản lý lớp.
              </p>
            </div>
            <fieldset>
              <legend className="label">Quyền theo tab</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {PERMISSIONS.map((p) => (
                  <label key={p.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-brand-200 px-3 py-2 text-sm dark:border-brand-700">
                    <input
                      type="checkbox"
                      checked={modal.form.permissions.includes(p.key)}
                      onChange={() => togglePerm(p.key)}
                    />
                    {p.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setModal(null)}>Hủy</button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Đang lưu..." : modal.mode === "edit" ? "Lưu tài khoản" : "Tạo tài khoản"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={resetTarget !== null} onClose={() => { setResetTarget(null); setResetPassword(""); }} title="Đặt lại mật khẩu">
        {resetTarget && (
          <form onSubmit={resetPw} className="space-y-3">
            <p className="text-sm text-stone-600 dark:text-stone-300">
              Đặt lại mật khẩu cho tài khoản <strong>{resetTarget.username}</strong>.
              Mật khẩu mới tối thiểu 8 ký tự.
            </p>
            <div>
              <label className="label" htmlFor="reset-pw">Mật khẩu mới *</label>
              <input
                id="reset-pw"
                type="password"
                className="input"
                required
                minLength={8}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => { setResetTarget(null); setResetPassword(""); }}>Hủy</button>
              <button type="submit" className="btn-primary" disabled={resetting}>
                {resetting ? "Đang đặt lại..." : "Đặt lại mật khẩu"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={toDelete !== null}
        title="Xóa tài khoản"
        message={toDelete ? `Xóa tài khoản ${toDelete.username}? Người này sẽ không đăng nhập được nữa.` : ""}
        onConfirm={deleteAccount}
        onCancel={() => setToDelete(null)}
        busy={deleting}
      />
    </div>
  );
}
