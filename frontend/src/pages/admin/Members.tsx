import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, money, num, orderCode } from '../../format';
import { useAsync } from '../../hooks/useAsync';
import { Icon } from '../../icons';
import type { Member, MemberList, PointsSummary } from '../../types';
import { AdminHead, FilterTabs, IconAction, Table, useFilterTab } from './adminUi';
import { useSection } from './hooks';

/* Thành viên (admin backlog #10, plan 2026-12-03-account-addresses-returns-points part C): every shopper's reward points
   and member tier. Points come from delivered orders (1 per 10.000đ), minus refunds; the shop may add or remove points
   by hand with a reason. The tier follows the points from orders only and is just shown (owner, 05/12/2026). */

const KIND: Record<string, string> = { order: 'Đơn đã giao', return: 'Hoàn tiền', manual: 'Điều chỉnh tay' };

function PointHistory({ member }: { member: Member }) {
  const { data, error, reload } = useAsync(() => api<PointsSummary>(`/admin/members/${member.id}/points`), [member.id]);
  return (
    <div className="member-history">
      <h2>Điểm của {member.name}</h2>
      {error ? <ErrorState error={error} onRetry={reload} /> : !data ? <SectionLoading /> : (
        <>
          <p className="form-hint">Số dư <b>{num(data.balance)}</b> điểm · tích lũy từ đơn {num(data.earned)} · hạng {data.tier.label}{data.next ? ` (thiếu ${num(data.next.need)} điểm để lên ${data.next.label})` : ''}</p>
          {data.entries.length ? (
            <ul className="member-entries">
              {data.entries.map(e => (
                <li key={e.id}>
                  <span><b>{e.reason || KIND[e.kind]}</b><small>{formatDate(e.created_at)} · {KIND[e.kind]}{e.order_id ? ` · #${orderCode(e.order_id)}` : ''}{e.created_by_name ? ` · bởi ${e.created_by_name}` : ''}{e.simulated ? ' · mô phỏng' : ''}</small></span>
                  <b className={e.change > 0 ? 'points-plus' : 'points-minus'}>{e.change > 0 ? '+' : '−'}{num(Math.abs(e.change))}</b>
                </li>
              ))}
            </ul>
          ) : <p className="form-hint">Chưa có thay đổi điểm nào.</p>}
        </>
      )}
    </div>
  );
}

function AdjustPoints({ member, onSaved }: { member: Member; onSaved: () => void }) {
  const { closeModal, toast } = useApp();
  const [sign, setSign] = useState<1 | -1>(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const change = sign * Number(form.get('amount') || 0);
    setBusy(true); setError('');
    try {
      await api(`/admin/members/${member.id}/points`, { method: 'POST', body: { change, reason: String(form.get('reason') || '') } });
      closeModal();
      toast(`Đã ${change > 0 ? 'cộng' : 'trừ'} ${num(Math.abs(change))} điểm cho ${member.name}.`);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="admin-form member-adjust" id="member-adjust-form" onSubmit={submit}>
      <h2>Điều chỉnh điểm · {member.name}</h2>
      <p className="form-hint">Số dư hiện tại {num(member.balance)} điểm. Điểm điều chỉnh tay không đổi hạng thành viên (hạng tính theo điểm từ đơn hàng) và không làm số dư âm.</p>
      <div className="admin-segmented" role="group" aria-label="Cộng hay trừ">
        <button type="button" aria-pressed={sign === 1} onClick={() => setSign(1)}>Cộng điểm</button>
        <button type="button" aria-pressed={sign === -1} onClick={() => setSign(-1)}>Trừ điểm</button>
      </div>
      <div className="field"><label htmlFor="member-points">Số điểm</label><input id="member-points" name="amount" type="number" required min={1} max={sign === -1 ? Math.max(1, member.balance) : 100000} defaultValue={10} /></div>
      <div className="field"><label htmlFor="member-reason">Lý do</label><input id="member-reason" name="reason" required minLength={3} maxLength={200} placeholder="Ví dụ: quà tri ân khách hàng thân thiết" /></div>
      <div className="form-error" role="alert">{error}</div>
      <button type="submit" className="button primary wide" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Đang lưu…' : <>{sign === 1 ? 'Cộng điểm' : 'Trừ điểm'} <Icon name="check" /></>}</button>
    </form>
  );
}

export function MembersSection() {
  const { showModal } = useApp();
  const tab = useFilterTab('tat-ca');
  const { data, error, reload } = useSection('thanh-vien', () => api<MemberList>('/admin/members'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <SectionLoading />;
  const tabs = [
    { key: 'tat-ca', label: 'Tất cả', test: () => true },
    { key: 'co-diem', label: 'Có điểm', test: (m: Member) => m.balance > 0 },
    ...[...data.tiers].reverse().map(t => ({ key: t.key, label: t.label, test: (m: Member) => m.tier.key === t.key })),
  ];
  const current = tabs.find(t => t.key === tab) ?? tabs[0];
  const rows = data.members.filter(current.test);
  const ladder = data.tiers.map(t => `${t.label} từ ${num(t.from)}`).join(' · ');
  return (
    <>
      <AdminHead title="Thành viên" description={`Điểm thưởng và hạng của khách. 1 điểm cho mỗi ${money(data.rate)} của đơn đã giao, trừ lại khi hoàn tiền. Hạng theo điểm tích lũy từ đơn: ${ladder} điểm; chỉ để hiển thị, không kèm ưu đãi.`} />
      <FilterTabs label="Lọc theo hạng" current={current.key} tabs={tabs.map(t => ({ key: t.key, label: t.label, count: data.members.filter(t.test).length }))} />
      <Table cards key={current.key} headers={['Khách', 'Hạng', 'Tích lũy từ đơn', 'Số dư', 'Thay đổi gần nhất', 'Thao tác']} searchLabel="Tìm theo tên hoặc email"
        search={rows.map(m => `${m.name} ${m.email}`)} empty="Không có khách nào ở mục này."
        rows={rows.map(m => [
          <span className="return-cell"><b>{m.name}</b><small className="cell-sub">{m.email}{m.simulated ? ' · mô phỏng' : ''}</small></span>,
          <span className={`tier-badge tier-${m.tier.key}`}>{m.tier.label}</span>,
          num(m.earned), <b>{num(m.balance)}</b>,
          m.last_change_at ? formatDate(m.last_change_at) : '—',
          <>
            <IconAction kind="view" label={`Lịch sử điểm của ${m.email}`} data-member-history={m.id} onClick={() => showModal(<PointHistory member={m} />, false, 'Lịch sử điểm')} />
            <IconAction kind="edit" label={`Điều chỉnh điểm của ${m.email}`} data-member-adjust={m.id} onClick={() => showModal(<AdjustPoints member={m} onSaved={reload} />, true, 'Điều chỉnh điểm')} />
          </>,
        ])} />
    </>
  );
}
