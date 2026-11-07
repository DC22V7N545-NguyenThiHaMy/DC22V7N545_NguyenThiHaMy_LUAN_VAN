import { useState } from 'react';
import { useApp } from '../context';
import { money } from '../format';
import { Icon } from '../icons';
import type { VietQRInfo } from '../types';

/** Bank-transfer QR with the details typed out (and copyable) for shoppers who transfer by hand. */
export function VietQRCard({ info, onReported, busy = false }: { info: VietQRInfo; onReported?: () => void; busy?: boolean }) {
  const { toast } = useApp();
  const [failed, setFailed] = useState(false);
  const copy = (label: string, value: string) =>
    navigator.clipboard?.writeText(value).then(() => toast(`Đã sao chép ${label}.`), () => toast(value));
  const rows: [string, string, string][] = [
    ['Ngân hàng', info.bank, ''], ['Số tài khoản', info.account_no, 'số tài khoản'], ['Chủ tài khoản', info.account_name, ''],
    ['Số tiền', money(info.amount), 'số tiền'], ['Nội dung', info.content, 'nội dung'],
  ];
  return (
    <div className="vietqr-card">
      {failed
        ? <div className="vietqr-fallback"><Icon name="ticket" /><p>Chưa tải được ảnh QR. Bạn vẫn có thể chuyển khoản theo thông tin bên cạnh.</p></div>
        : <img src={info.image_url} alt={`Mã VietQR chuyển ${money(info.amount)} với nội dung ${info.content}`} width={280} height={340} onError={() => setFailed(true)} />}
      <div>
        <span className="small-label">QUÉT BẰNG ỨNG DỤNG NGÂN HÀNG</span>
        <dl>
          {rows.filter(([, value]) => value).map(([label, value, copyLabel]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}{copyLabel && <button type="button" className="vietqr-copy" aria-label={`Sao chép ${copyLabel}`} onClick={() => void copy(copyLabel, label === 'Số tiền' ? String(info.amount) : value)}>Sao chép</button>}</dd>
            </div>
          ))}
        </dl>
        <p className="form-hint">Giữ nguyên nội dung <b>{info.content}</b> để cửa hàng đối chiếu. Đơn được xác nhận khi tiền vào tài khoản.</p>
        {onReported && <button type="button" className="button primary small" disabled={busy} aria-busy={busy || undefined} onClick={onReported}><Icon name="check" /> {busy ? 'Đang gửi…' : 'Tôi đã chuyển khoản'}</button>}
      </div>
    </div>
  );
}
