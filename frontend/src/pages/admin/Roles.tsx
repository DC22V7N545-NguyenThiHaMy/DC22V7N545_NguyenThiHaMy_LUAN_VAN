import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { A, ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { num } from '../../format';
import { Icon } from '../../icons';
import type { StaffRole } from '../../types';
import { AdminHead, IconAction, PERMISSIONS, Table } from './adminUi';
import { useSection } from './hooks';

/* Vai trò & phân quyền (plan 2026-12-05-admin-l5-roles, #26): staff roles, each a set of the nine permissions, one per
   sidebar group. A staff account holds one role (set on its row in Người dùng); an admin holds every permission. A change
   takes effect on the holders' next request. Only an admin hands out Hệ thống (the server refuses anyone else). */

function RoleForm({ item, onSaved }: { item: StaffRole | null; onSaved: () => void }) {
  const { closeModal, toast, user } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      const body = { name: String(form.get('name') || ''), permissions: form.getAll('permissions').map(String) };
      await api<StaffRole>('/admin/roles' + (item ? `/${item.id}` : ''), { method: item ? 'PUT' : 'POST', body });
      closeModal();
      toast(item ? 'Đã lưu vai trò. Người giữ vai trò thấy thay đổi ở lần thao tác kế tiếp.' : 'Đã tạo vai trò.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>{item ? `Sửa vai trò “${item.name}”` : 'Tạo vai trò'}</h2>
      <form id="admin-role-form" className="role-form" onSubmit={submit}>
        <div className="field"><label htmlFor="role-name">Tên vai trò</label><input id="role-name" name="name" required minLength={2} maxLength={80} defaultValue={item?.name ?? ''} placeholder="Nhân viên kho" /></div>
        <fieldset className="role-permissions">
          <legend>Quyền</legend>
          {PERMISSIONS.map(p => {
            const locked = p.key === 'he-thong' && user?.role !== 'admin';
            return (
              <label key={p.key} className="filter-option" title={locked ? 'Chỉ quản trị viên được trao quyền Hệ thống' : undefined}>
                <input type="checkbox" name="permissions" value={p.key} defaultChecked={item?.permissions.includes(p.key) ?? false} disabled={locked} data-permission={p.key} /> {p.label}
              </label>
            );
          })}
        </fieldset>
        <p className="form-hint">Mỗi quyền mở một nhóm trên thanh điều hướng. Hệ thống gồm Cài đặt, Nhật ký, Vai trò và tài khoản nhân viên: chỉ quản trị viên được trao quyền này.</p>
        <div className="form-error">{error}</div>
        <button type="submit" className="button primary wide" disabled={busy}>{item ? 'Lưu thay đổi' : 'Tạo vai trò'} <Icon name="check" /></button>
      </form>
    </>
  );
}

export function RolesSection() {
  const { showModal, closeModal, toast } = useApp();
  const { data, error, reload } = useSection('vai-tro', () => api<{ roles: StaffRole[] }>('/admin/roles'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const form = (item: StaffRole | null) => showModal(<RoleForm item={item} onSaved={reload} />, false, item ? 'Sửa vai trò' : 'Tạo vai trò');
  const remove = (r: StaffRole) => showModal(
    <>
      <h2>Xóa vai trò “{r.name}”?</h2>
      <p className="modal-note" style={{ marginBottom: 25 }}>Vai trò chưa gán cho ai nên xóa không ảnh hưởng tài khoản nào.</p>
      <button className="button primary" data-confirm-delete-role={r.id} onClick={async event => {
        const button = event.currentTarget; button.disabled = true; button.setAttribute('aria-busy', 'true');
        try { await api(`/admin/roles/${r.id}`, { method: 'DELETE' }); closeModal(); toast('Đã xóa vai trò.'); reload(); }
        catch (err) { button.disabled = false; button.removeAttribute('aria-busy'); toast(`Chưa xóa được: ${errorMessage(err)}`, true); }
      }}>Xác nhận xóa</button>
    </>, true);
  return (
    <>
      <AdminHead title="Vai trò & phân quyền" description="Mỗi vai trò là một nhóm quyền theo thanh điều hướng. Gán vai trò cho tài khoản nhân viên ở trang Người dùng. Quản trị viên luôn có mọi quyền."
        action={<button className="button primary small" data-add-role onClick={() => form(null)}><Icon name="plus" /> Tạo vai trò</button>} />
      <div className="role-matrix">
      <Table cards headers={['Vai trò', ...PERMISSIONS.map(p => p.label), 'Nhân viên', 'Thao tác']}
        empty="Chưa có vai trò nào. Bấm “Tạo vai trò” để bắt đầu."
        rows={data.roles.map(r => [
          <b data-role-name={r.id}>{r.name}</b>,
          ...PERMISSIONS.map(p => r.permissions.includes(p.key)
            ? <span className="role-mark is-on" data-role-permission={`${r.id}:${p.key}`}><Icon name="check" /><span className="visually-hidden">Có</span></span>
            : <span className="role-mark" aria-label="Không">–</span>),
          r.members ? <A href="/quan-tri/nguoi-dung?loc=quan-tri">{num(r.members)} người</A> : <span className="cell-sub">Chưa gán</span>,
          <>
            <IconAction kind="edit" label="Sửa" data-edit-role={r.id} onClick={() => form(r)} />
            <IconAction kind="delete" label="Xóa" reason={r.members ? 'đang gán cho nhân viên, đổi vai trò của họ trước' : undefined} data-delete-role={r.id} disabled={r.members > 0} onClick={() => remove(r)} />
          </>,
        ])} />
      </div>
    </>
  );
}
