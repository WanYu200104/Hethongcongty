"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ConfirmDialog, EmptyState, Modal, Select, toast } from "@/components/ui";
import AvatarPicker, { AvatarBadge, AVATAR_CHANGED_EVENT } from "@/components/AvatarPicker";
import {
  DataTable,
  PageHeader,
  TableSkeleton,
  THead,
  TH,
  TR,
  TD,
} from "@/components/primitives";
import { TopBarActions } from "@/components/TopBarActions";

export const dynamic = "force-dynamic";

type PermissionItem = { key: string; label: string };

type Account = {
  id: number;
  username: string;
  avatar?: string | null;
  staffId: number | null;
  staffName?: string | null;
  permissions: string[];
  active: boolean;
};
type StaffLite = { id: number; name: string; role: string };
type Me = { id: number; username: string; avatar?: string | null; staffId: number | null; permissions: string[] };

type AccountForm = {
  username: string;
  password: string;
  staffId: string; // "" = không gắn nhân sự (admin)
  permissions: string[];
  active: boolean;
};

const EMPTY_FORM: AccountForm = { username: "", password: "", staffId: "", permissions: [], active: true };

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [catalog, setCatalog] = useState<PermissionItem[]>([]);
  const [staffList, setStaffList] = useState<StaffLite[]>([]);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteError, setDeleteError] = useState("");

  const [modal, setModal] = useState<{ mode: "create" | "edit"; account: Account | null; form: AccountForm } | null>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resetTarget, setResetTarget] = useState<Account | null>(null);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [changingPw, setChangingPw] = useState(false);

  const router = useRouter();
  const [myAvatar, setMyAvatar] = useState<string | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  /* Số thứ tự lần load() — response của lần load cũ về sau (chậm hơn) thì
     bỏ qua, để không ghi đè state mới bằng dữ liệu cũ (vd. avatar vừa đổi
     bị reset về null vì lần load trước lúc đổi về chậm hơn). */
  const loadSeq = useRef(0);

  const load = async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const [accs, staff, meData] = await Promise.all([
        apiFetch<{ accounts: Account[]; permissionCatalog: PermissionItem[] }>("/api/accounts"),
        apiFetch<StaffLite[]>("/api/staff"),
        apiFetch<{ user: Me }>("/api/auth/me").then((d) => d.user),
      ]);
      if (seq !== loadSeq.current) return; // đã có lần load mới hơn: bỏ response cũ
      setAccounts(accs.accounts);
      setCatalog(accs.permissionCatalog);
      setStaffList(staff);
      setMe(meData);
    } catch (e) {
      if (seq !== loadSeq.current) return;
      toast(e instanceof Error ? e.message : "Không tải được danh sách tài khoản", "error");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (me) setMyAvatar(me.avatar ?? null);
  }, [me]);

  const saveMyAvatar = async (next: string | null) => {
    setMyAvatar(next);
    setSavingAvatar(true);
    let saved: { id: number; avatar: string | null };
    try {
      saved = await apiFetch<{ id: number; avatar: string | null }>("/api/accounts/avatar", {
        method: "POST",
        body: JSON.stringify({ avatar: next }),
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không lưu được ảnh đại diện", "error");
      setMyAvatar(me?.avatar ?? null);
      setSavingAvatar(false);
      return;
    }
    /* POST đã lưu thành công — lấy avatar trả về làm nguồn đúng duy nhất và
       áp ngay cho cả 3 chỗ hiển thị, không chờ load() lại (tránh lần load cũ
       về chậm ghi đè) hay router.refresh() (tránh sidebar cập nhật chậm):
       - picker: myAvatar; - bảng tài khoản: dòng của mình trong accounts;
       - sidebar: event AVATAR_CHANGED_EVENT (Sidebar lắng nghe). */
    const savedAvatar = saved.avatar ?? null;
    setMyAvatar(savedAvatar);
    setMe((prev) => (prev ? { ...prev, avatar: savedAvatar } : prev));
    setAccounts((prev) => prev.map((a) => (a.id === saved.id ? { ...a, avatar: savedAvatar } : a)));
    window.dispatchEvent(new CustomEvent(AVATAR_CHANGED_EVENT, { detail: savedAvatar }));
    toast(next ? "Đã đổi ảnh đại diện" : "Đã xóa ảnh đại diện");
    router.refresh(); // sidebar lấy avatar từ layout server (nguồn đúng sau reload)
    setSavingAvatar(false);
    await load(); // kiểm tra lại từ server; load() có chặn response cũ
  };

  const labelOf = (key: string) => catalog.find((p) => p.key === key)?.label ?? key;

  const togglePerm = (key: string) => {
    if (!modal) return;
    const perms = modal.form.permissions.includes(key)
      ? modal.form.permissions.filter((p) => p !== key)
      : [...modal.form.permissions, key];
    setModal({ ...modal, form: { ...modal.form, permissions: perms } });
  };

  const onPickStaff = (id: string) => {
    if (!modal) return;
    const staffId = id;
    const form = { ...modal.form, staffId };
    // Gợi ý quyền mặc định khi tạo mới: giáo viên/trợ giảng chỉ điểm danh.
    if (modal.mode === "create") {
      const person = staffList.find((s) => String(s.id) === id);
      if (person && (person.role === "Giáo viên" || person.role === "Trợ giảng")) {
        form.permissions = ["attendance"];
      } else if (person) {
        form.permissions = catalog.map((c) => c.key).filter((k) => k !== "accounts");
      }
    }
    setModal({ ...modal, form });
  };

  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    if (!modal.form.username.trim()) {
      toast("Chưa nhập tên đăng nhập.", "error");
      return;
    }
    if (modal.mode === "create" && !modal.form.password) {
      toast("Tài khoản mới cần có mật khẩu.", "error");
      return;
    }
    if (modal.form.password && modal.form.password.length < 8) {
      toast("Mật khẩu cần ít nhất 8 ký tự.", "error");
      return;
    }
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        username: modal.form.username.trim(),
        staffId: modal.form.staffId ? Number(modal.form.staffId) : null,
        permissions: modal.form.permissions,
        active: modal.form.active,
      };
      if (modal.form.password) body.password = modal.form.password;
      if (modal.mode === "create") {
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
      setDeleteError("");
      setToDelete(null);
      load();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Không xóa được tài khoản");
      setToDelete(null);
    } finally {
      setDeleting(false);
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

  // Chỉ tài khoản quản trị (được cấp tab Quản lý tài khoản) mới tự đổi được
  // mật khẩu của mình — như hệ gốc (isAdmin = có quyền "accounts").
  const canChangeOwnPassword = me !== null && me.permissions.includes("accounts");

  return (
    <div className="space-y-6">
      <TopBarActions>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setModal({ mode: "create", account: null, form: EMPTY_FORM })}
        >
          + Tạo tài khoản
        </button>
      </TopBarActions>
      <PageHeader
        title="Quản lý tài khoản"
        info={<span className="text-[14px] text-[var(--ink-muted)]">{accounts.length} tài khoản</span>}
      />
      <p className="mb-3 max-w-3xl text-[14px] leading-[1.45] text-[var(--ink-muted)]">
        Mỗi tài khoản gắn với một nhân sự có sẵn và chỉ thấy đúng các tab được tick cấp dưới đây — tab không được cấp sẽ
        ẩn hẳn khỏi màn hình của tài khoản đó. Mặc định giáo viên và trợ giảng chỉ được cấp mục Điểm danh học sinh, và
        chỉ điểm danh được các lớp mình dạy hoặc trợ giảng. Tài khoản phụ không tự đổi được mật khẩu: chỉ đăng nhập bằng
        mật khẩu do quản trị viên cấp tại đây (nút “Đặt lại mật khẩu” ở từng dòng).
      </p>
      {me && (
        <section className="soft-panel max-w-[960px] rounded-[22px] p-6">
          <AvatarPicker value={myAvatar} onChange={(v) => void saveMyAvatar(v)} disabled={savingAvatar} name={me.username} />
        </section>
      )}
      {deleteError && <p className="mb-2 text-[14px] text-[#B3402A]">{deleteError}</p>}

      {loading ? (
        <TableSkeleton
          columns={[{ width: "w-1/5" }, { width: "w-1/5" }, { width: "w-2/5" }, { width: "w-1/5" }]}
        />
      ) : accounts.length === 0 ? (
        <EmptyState title="Chưa có tài khoản nào." />
      ) : (
        <div className="soft-panel overflow-hidden rounded-[22px]">
          <DataTable>
            <THead>
              <TR>
                <TH>Tên đăng nhập</TH>
                <TH>Nhân sự</TH>
                <TH>Tab được cấp</TH>
                <TH>Trạng thái</TH>
                <TH>Thao tác</TH>
              </TR>
            </THead>
            <tbody>
              {accounts.map((a) => (
                <TR key={a.id}>
                  <TD>
                    <span className="flex items-center gap-2.5">
                      <AvatarBadge avatar={a.avatar} name={a.username} size={32} />
                      <span className="font-medium whitespace-nowrap">{a.username}</span>
                    </span>
                  </TD>
                  <TD className="whitespace-nowrap">{a.staffName || "—"}</TD>
                  <TD>
                    <div className="flex max-w-md flex-wrap gap-1">
                      {a.permissions.length === 0 && (
                        <span className="text-[var(--ink-muted)]">Chưa cấp tab nào</span>
                      )}
                      {a.permissions.map((p) => (
                        <span
                          key={p}
                          className="whitespace-nowrap rounded bg-[var(--badge-linked-bg)] px-1.5 py-0.5 text-xs font-medium text-[var(--badge-linked-text)]"
                        >
                          {labelOf(p)}
                        </span>
                      ))}
                    </div>
                  </TD>
                  <TD className="whitespace-nowrap">{a.active ? "Đang hoạt động" : "Đã khóa"}</TD>
                  <TD>
                    <div className="flex gap-2 whitespace-nowrap">
                      <button
                        type="button"
                        className="font-medium text-[var(--ink-secondary)] hover:underline"
                        aria-label={`Sửa tài khoản ${a.username}`}
                        onClick={() =>
                          setModal({
                            mode: "edit",
                            account: a,
                            form: {
                              username: a.username,
                              password: "",
                              staffId: a.staffId != null ? String(a.staffId) : "",
                              permissions: [...a.permissions],
                              active: a.active,
                            },
                          })
                        }
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        className="font-medium text-[var(--ink-secondary)] hover:underline"
                        aria-label={`Đặt lại mật khẩu tài khoản ${a.username}`}
                        onClick={() => setResetTarget(a)}
                      >
                        Đặt lại mật khẩu
                      </button>
                      <button
                        type="button"
                        className="font-medium text-[#B3402A] hover:underline"
                        aria-label={`Xóa tài khoản ${a.username}`}
                        onClick={() => setToDelete(a)}
                      >
                        Xóa
                      </button>
                    </div>
                  </TD>
                </TR>
              ))}
            </tbody>
          </DataTable>
        </div>
      )}

      {/* Đổi mật khẩu của chính mình — chỉ tài khoản quản trị */}
      {canChangeOwnPassword && (
        <section className="soft-panel max-w-[960px] rounded-[22px] p-6">
          <div className="grid gap-6 md:grid-cols-[32%_68%]">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--ink-primary)]">Đổi mật khẩu của tôi</h2>
              <p className="mt-1 text-[13px] leading-[1.45] text-[var(--ink-secondary)]">
                Chỉ tài khoản quản trị mới tự đổi được mật khẩu của mình tại đây.
              </p>
            </div>
            <form onSubmit={changeMyPassword} className="space-y-4">
              <div>
                <label className="label" htmlFor="cur-pw">Mật khẩu hiện tại *</label>
                <input
                  id="cur-pw"
                  type="password"
                  className="input"
                  required
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
              <div>
                <label className="label" htmlFor="new-pw">Mật khẩu mới (tối thiểu 8 ký tự) *</label>
                <input
                  id="new-pw"
                  type="password"
                  className="input"
                  required
                  minLength={8}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <div className="flex justify-end">
                <button type="submit" className="btn-primary" disabled={changingPw}>
                  {changingPw ? "Đang đổi..." : "Cập nhật mật khẩu"}
                </button>
              </div>
            </form>
          </div>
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
                autoComplete="off"
              />
            </div>
            <div>
              <label className="label" htmlFor="acc-password">
                {modal.mode === "edit" ? "Mật khẩu mới (để trống = giữ nguyên)" : "Mật khẩu (tối thiểu 8 ký tự) *"}
              </label>
              <input
                id="acc-password"
                type="password"
                className="input"
                required={modal.mode === "create"}
                minLength={8}
                value={modal.form.password}
                onChange={(e) => setModal({ ...modal, form: { ...modal.form, password: e.target.value } })}
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="label" htmlFor="acc-staff">Gắn với nhân sự</label>
              <Select
                value={modal.form.staffId}
                placeholder="— Không gắn nhân sự —"
                ariaLabel="Gắn với nhân sự"
                options={[
                  { value: "", label: "Không gắn nhân sự" },
                  ...staffList.map((s) => ({ value: String(s.id), label: `${s.name} (${s.role})` })),
                ]}
                onChange={(v) => onPickStaff(String(v))}
              />
            </div>
            <fieldset>
              <legend className="label">Các tab tài khoản này được vào</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {catalog.map((p) => (
                  <label
                    key={p.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-default)] px-3 py-2 text-[15px] text-[var(--ink-primary)]"
                  >
                    <input
                      type="checkbox"
                      checked={modal.form.permissions.includes(p.key)}
                      onChange={() => togglePerm(p.key)}
                      className="accent-[var(--accent-soft-ink)]"
                      aria-label={`Cấp tab ${p.label}`}
                    />
                    {p.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex items-center gap-2 text-[14px] text-[var(--ink-primary)]">
              <input
                type="checkbox"
                checked={modal.form.active}
                onChange={(e) => setModal({ ...modal, form: { ...modal.form, active: e.target.checked } })}
                className="accent-[var(--accent-soft-ink)]"
              />
              Tài khoản đang hoạt động (bỏ tick = khóa đăng nhập)
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setModal(null)}>Hủy</button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Đang lưu..." : modal.mode === "edit" ? "Lưu tài khoản" : "Tạo tài khoản"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {resetTarget && (
        <ResetPasswordModal target={resetTarget} onClose={() => setResetTarget(null)} />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="Xóa tài khoản"
        message={toDelete ? `Xóa tài khoản “${toDelete.username}”? Người dùng này sẽ không đăng nhập được nữa.` : ""}
        onConfirm={deleteAccount}
        onCancel={() => setToDelete(null)}
        busy={deleting}
      />
    </div>
  );
}

function ResetPasswordModal({ target, onClose }: { target: Account; onClose: () => void }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setError("");
    if (newPassword.length < 8) {
      setError("Mật khẩu mới cần ít nhất 8 ký tự.");
      return;
    }
    if (newPassword !== confirm) {
      setError("Mật khẩu mới nhập lại không khớp.");
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/api/accounts/${target.id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword }),
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đặt lại được mật khẩu");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Đặt lại mật khẩu — ${target.username}`}>
      {done ? (
        <>
          <p className="text-[15px] text-[var(--ink-primary)]">
            Đã đặt mật khẩu mới cho tài khoản “{target.username}”. Hãy báo mật khẩu này cho người dùng; họ đăng nhập bằng
            mật khẩu đó và không tự đổi được.
          </p>
          <div className="mt-4 flex justify-end">
            <button type="button" className="btn-primary" onClick={onClose}>Đóng</button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-3 text-[14px] text-[var(--ink-muted)]">
            Mật khẩu mới có hiệu lực ngay, không cần mật khẩu cũ. Tài khoản này không tự đổi được mật khẩu.
          </p>
          <div className="space-y-3">
            <div>
              <label className="label" htmlFor="reset-pw">Mật khẩu mới</label>
              <input
                id="reset-pw"
                type="password"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="label" htmlFor="reset-pw-confirm">Nhập lại mật khẩu mới</label>
              <input
                id="reset-pw-confirm"
                type="password"
                className="input"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
              />
            </div>
          </div>
          {error && <p className="mt-3 text-[14px] text-[#B3402A]">{error}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
            <button type="button" className="btn-primary" disabled={saving} onClick={submit}>
              {saving ? "Đang lưu…" : "Đặt mật khẩu"}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
