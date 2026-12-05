import { useState } from 'react';
import { api, errorMessage } from '../../api';
import { ErrorState, SectionLoading } from '../../components/common';
import { useApp } from '../../context';
import { formatDate, num, percent } from '../../format';
import { Icon } from '../../icons';
import type { DatasetInfo, ImportReport } from '../../types';
import { AdminHead, Table } from './adminUi';
import { useSection } from './hooks';
import { Tabs } from './adminUi';

/* Dữ liệu: dataset health and the CSV import. */
export function DatasetSection() {
  const { data: d, error, reload } = useSection('dataset', () => api<DatasetInfo>('/admin/dataset'));
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!d) return <SectionLoading />;
  return (
    <>
      <AdminHead title="Dữ liệu" description="Nguồn dữ liệu, tình trạng ảnh và cách nhập sản phẩm từ file CSV" />
      <div className="admin-metrics">
        {([['Sản phẩm', d.products], ['Ảnh hợp lệ', d.valid_images], ['Tài khoản mô phỏng', d.simulated_users], ['Tương tác mô phỏng', d.simulated_interactions]] as [string, number][]).map(([label, value]) => (
          <article className="metric-card" key={label}><span className="small-label">{label}</span><strong>{num(value)}</strong></article>
        ))}
      </div>
      <DataHealthPanel h={d.health} products={d.products} images={d.valid_images} />
      <Tabs label="Dữ liệu" tabs={[
        { id: 'chat-luong', label: 'Chất lượng & nguồn', content: () => (
          <>
      <div className="admin-panels">
        <article className="admin-panel"><h2>Trường còn thiếu trong catalog</h2>
          {([['image', 'Ảnh gốc'], ['description', 'Mô tả'], ['material', 'Chất liệu'], ['clip_text', 'Văn bản riêng cho CLIP'], ['variants_in_stock', 'Không còn size nào trong kho']] as const).map(([key, label]) => (
            <div className="ai-status-line" key={key}><span>{label}</span><b className={d.quality.missing[key] ? 'is-warn' : ''}>{num(d.quality.missing[key])} / {num(d.products)}</b></div>
          ))}
          <p className="form-hint">Thiếu “Văn bản riêng cho CLIP” không phải lỗi: CLIP dùng tên, mô tả, màu, chất liệu và phong cách thay thế.</p>
        </article>
        <article className="admin-panel"><h2>Độ mới dữ liệu</h2>
          {([['Sản phẩm thêm gần nhất', d.quality.latest_product], ['Tương tác gần nhất', d.quality.latest_interaction], ['Tương tác thật gần nhất', d.quality.latest_real_interaction], ['Đặc trưng CLIP cập nhật', d.quality.latest_embedding]] as const).map(([label, value]) => (
            <div className="ai-status-line" key={label}><span>{label}</span><b>{value ? formatDate(value) : 'Chưa có'}</b></div>
          ))}
          <div className="ai-status-line"><span>Phiên bản lược đồ dữ liệu</span><b>{d.quality.schema_version || '—'}</b></div>
          <p className="form-hint">Dữ liệu mô phỏng và dữ liệu thật được tách bằng cột <code>simulated</code>; mọi số liệu mô phỏng có nhãn riêng.</p>
        </article>
      </div>
      <article className="admin-panel">
        <h2>Nguồn dữ liệu</h2>
        <p>{d.source}</p>
        {/* The counts already sit in the cards at the top; only what they do not say stays here. */}
        <p className="dataset-note">Ảnh và metadata nguồn được lưu trong manifest; giá, thông tin mua hàng và lịch sử seed là minh họa.</p>
      </article>
          </>
        ) },
        { id: 'nhap', label: 'Nhập dữ liệu', content: () => (
          <>
      <CsvImport />
      <article className="admin-panel">
        <h2>Nhập dữ liệu CSV trên máy</h2>
        <p>Chạy lệnh trong thư mục dự án. Ảnh phải nằm trong static/images hoặc static/uploads và có đường dẫn /static/... hợp lệ. Bản ghi trùng tên được bỏ qua (không ghi đè); lỗi được báo theo dòng. Nên sao lưu cơ sở dữ liệu trước khi nhập.</p>
        <div className="dataset-columns">python scripts/import_dataset.py data/raw/products.csv</div>
        <h3 className="method-subhead">Các cột hỗ trợ</h3>
        <div className="dataset-columns">{d.csv_columns.join(', ')}</div>
      </article>
          </>
        ) },
      ]} />
    </>
  );
}

const IMPORT_STATUS: Record<string, [string, string]> = { new: ['Sẽ thêm', 'completed'], added: ['Đã thêm', 'completed'], duplicate: ['Trùng tên · bỏ qua', 'running'], error: ['Lỗi', 'failed'] };

/** UI-42: check a product CSV row by row (nothing written), then add only the new, valid rows after a confirmation.
 *  Also opened from "Import CSV" on the products page (03/12/2026), which reloads its list through onAdded. */
export function CsvImport({ onAdded }: { onAdded?: () => void } = {}) {
  const { toast } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send(step: 'preview' | 'commit') {
    if (!file) return;
    if (step === 'commit' && !window.confirm(`Thêm ${report?.new ?? 0} sản phẩm mới từ “${file.name}”? Các tên đã có sẽ được bỏ qua, không ghi đè.`)) return;
    const body = new FormData(); body.append('file', file);
    setBusy(true); setError('');
    try {
      const result = await api<ImportReport>(`/admin/import/${step}`, { method: 'POST', body });
      setReport(result);
      if (step === 'commit') { onAdded?.(); toast(`Đã thêm ${result.added ?? 0} sản phẩm. Nhớ tạo đặc trưng CLIP cho chúng ở trang Mô hình gợi ý.`); }
    } catch (err) {
      setError(errorMessage(err)); setReport(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="admin-panel csv-import">
      <h2>Nhập sản phẩm từ CSV</h2>
      <p>Bước 1 kiểm tra từng dòng và không ghi gì. Bước 2 chỉ thêm các dòng mới hợp lệ; tên đã có được bỏ qua, không bao giờ ghi đè. Tối đa 2 MB, 1.000 dòng, mã hóa UTF-8.</p>
      <p className="form-hint">Cột bắt buộc: <code>name, description, price, thumbnail, category, brand</code>. Ảnh dạng <code>/static/images/ten-file.jpg</code> và file phải có sẵn trên máy chủ. Tùy chọn: <code>gender, color, material, style, season, clip_text, stock, original_price, sizes</code> (size cách nhau bằng <code>|</code>, ví dụ <code>S|M|L</code>; <code>season</code> là Xuân, Hạ, Thu, Đông hoặc Quanh năm, để trống thì đoán theo tên và chất liệu). Danh mục hoặc thương hiệu chưa có sẽ được tạo mới.</p>
      <div className="csv-import-row">
        {/* The browser's own file button speaks the browser's language ("Choose file"); this one is in Vietnamese and still a real input. */}
        <label className="button outline small file-pick">
          <input type="file" className="visually-hidden" accept=".csv,text/csv" onChange={event => { setFile(event.target.files?.[0] ?? null); setReport(null); setError(''); }} />
          <Icon name="upload" /> Chọn file CSV
        </label>
        <span className="file-name">{file ? file.name : 'Chưa chọn file'}</span>
        <button type="button" className="button outline small" disabled={!file || busy} onClick={() => void send('preview')}>Kiểm tra (không ghi)</button>
        {report && report.added === undefined && report.new > 0 && <button type="button" className="button primary small" disabled={busy} onClick={() => void send('commit')}>Thêm {report.new} sản phẩm mới</button>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {report && (
        <>
          <p className="csv-summary">{report.added !== undefined ? `Đã thêm ${report.added} · ` : `${report.new} dòng sẽ thêm · `}{report.duplicates} trùng tên (bỏ qua) · {report.errors} lỗi</p>
          <Table headers={['Dòng', 'Tên', 'Kết quả', 'Chi tiết']} rows={report.rows.map(r => [
            r.line, r.name || '—', <span className={`status-pill ${IMPORT_STATUS[r.status][1]}`}>{IMPORT_STATUS[r.status][0]}</span>, [...r.errors, ...r.notes].join(' ') || '—',
          ])} />
        </>
      )}
    </article>
  );
}

/** Each check says what it measures, its value, and whether it is enough for the recommenders to work as described. */
function DataHealthPanel({ h, products, images }: { h: DatasetInfo['health']; products: number; images: number }) {
  const share = (part: number, whole: number) => percent(part / Math.max(1, whole));
  const checks: [string, string, string, boolean][] = [
    ['Ảnh hợp lệ', `${num(images)} / ${num(products)}`, 'CLIP và tìm bằng ảnh cần ảnh gốc cho mỗi thiết kế.', images === products],
    ['Đặc trưng CLIP hợp lệ', `${num(h.embeddings)} / ${num(products)}`, 'Thiết kế thiếu đặc trưng bị CLIP, Hybrid và tìm bằng ảnh bỏ qua.', h.embeddings === products],
    ['Tương tác thật', `${num(h.real_interactions)} / ${num(h.interactions)} (${share(h.real_interactions, h.interactions)})`, `Phần còn lại là mô phỏng. ${num(h.real_last_30d)} tương tác thật trong 30 ngày qua.`, h.real_interactions >= h.simulated_interactions],
    ['Người dùng có lịch sử', `${num(h.users_with_history)} (thật: ${num(h.real_users_with_history)})`, `${num(h.cold_users)} người có dưới ${h.cold_user_limit} sản phẩm, nên Hybrid dựa nhiều hơn vào hình ảnh với họ.`, h.cold_users <= h.users_with_history / 2],
    ['Sản phẩm có tương tác', `${num(h.items_with_history)} / ${num(h.items_total)} (${share(h.items_with_history, h.items_total)})`, 'Sản phẩm chưa ai tương tác không thể được CF gợi ý (cold-start); CLIP vẫn gợi ý được.', h.items_with_history >= h.items_total * 0.8],
    ['Độ dày ma trận người dùng–sản phẩm', share(h.density, 1), 'Tỉ lệ cặp người dùng–sản phẩm có tương tác. Ma trận càng thưa, CF càng khó.', h.density >= 0.01],
  ];
  return (
    <article className="admin-panel">
      <h2>Sức khỏe dữ liệu cho gợi ý</h2>
      <ul className="health-checks">
        {checks.map(([label, value, help, ok]) => (
          <li key={label} className={ok ? 'is-ok' : 'is-warn'}>
            <span className="health-icon"><Icon name={ok ? 'check' : 'alert'} /><span className="visually-hidden">{ok ? 'Đạt' : 'Cần chú ý'}</span></span>
            <div><b>{label}</b><p>{help}</p></div>
            <strong>{value}</strong>
          </li>
        ))}
      </ul>
    </article>
  );
}
