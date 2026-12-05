import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { A, Breadcrumb, MonoTitle } from '../components/common';
import { Img } from '../components/Img';
import { useApp } from '../context';
import { motionAllowed } from '../format';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { useStoreInfo, type StoreInfo } from '../storeInfo';

const TOPICS = ['Đơn hàng', 'Sản phẩm', 'Tài khoản', 'Gợi ý', 'Khác'];

/**
 * A real message to the shop (POST /api/contact): it reaches every admin as a notification, and by e-mail when SMTP is
 * set up. Success is shown only after the server accepts it. A hidden field catches bots; the server also rate-limits.
 */
function ContactForm() {
  const { user, toast } = useApp();
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(''); setState('sending');
    try {
      await api('/contact', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset(); setState('sent');
      toast('Đã gửi tin nhắn tới HỲ.MA.');
    } catch (err) {
      setError(errorMessage(err)); setState('idle');
    }
  }
  if (state === 'sent') {
    return (
      <div className="contact-sent" role="status">
        <p className="voucher-ok"><Icon name="check" /> Đã gửi tới quản trị viên của HỲ.MA</p>
        <p>Tin nhắn nằm trong mục Thông báo của quản trị viên. Đây là website đồ án nên chưa có cam kết thời gian phản hồi.</p>
        <button type="button" className="button outline small" onClick={() => setState('idle')}>Gửi tin nhắn khác</button>
      </div>
    );
  }
  return (
    <form className="contact-form" onSubmit={submit} noValidate={false}>
      <div className="field-row">
        <div className="field"><label htmlFor="contact-name">Họ tên</label><input id="contact-name" name="name" required minLength={2} maxLength={100} defaultValue={user?.full_name || ''} autoComplete="name" /></div>
        <div className="field"><label htmlFor="contact-email">Email để nhận phản hồi</label><input id="contact-email" name="email" type="email" required maxLength={200} defaultValue={user?.email || ''} autoComplete="email" /></div>
      </div>
      <div className="field"><label htmlFor="contact-topic">Chủ đề</label><select id="contact-topic" name="topic" defaultValue="Khác">{TOPICS.map(t => <option key={t}>{t}</option>)}</select></div>
      <div className="field"><label htmlFor="contact-message">Nội dung</label><textarea id="contact-message" name="message" required minLength={10} maxLength={2000} rows={5} placeholder="Ít nhất 10 ký tự. Nếu hỏi về đơn hàng, ghi kèm mã đơn." /></div>
      <div className="contact-trap" aria-hidden="true"><label htmlFor="contact-website">Website</label><input id="contact-website" name="website" tabIndex={-1} autoComplete="off" /></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={state === 'sending'} aria-busy={state === 'sending' || undefined}>{state === 'sending' ? 'Đang gửi…' : 'Gửi tin nhắn'}</button>
      <p className="form-hint">Thông tin chỉ dùng để trả lời bạn. Xem <A href="/thong-tin/bao-mat" className="underlined">Quyền riêng tư</A>.</p>
    </form>
  );
}

/** The questions that used to close the home page (moved to the contact page on 21/11/2026). */
const FAQ: [question: string, answer: string][] = [
  ['Làm thế nào để tìm đúng kích thước?', 'Mỗi thiết kế có các kích thước và tình trạng tồn kho riêng. Mở “Hướng dẫn kích thước” trên trang sản phẩm, so sánh số đo với món đồ bạn đang mặc thoải mái. Bảng số đo là tham khảo.'],
  ['Gợi ý dành cho bạn hoạt động như thế nào?', 'HỲ.MA kết hợp lịch sử xem, yêu thích và mua sắm với đặc trưng hình ảnh, văn bản CLIP. Khi bạn chưa có lịch sử, chúng mình bắt đầu từ sở thích bạn chọn và những thiết kế đang được quan tâm.'],
  ['Tôi có thể tìm thiết kế bằng một tấm ảnh không?', 'Có. Đăng nhập, chọn biểu tượng máy ảnh trong phần tìm kiếm và tải ảnh JPG, PNG hoặc WebP tối đa 5 MB. CLIP sẽ tìm thiết kế có hình ảnh tương đồng. Ảnh tìm kiếm không được lưu lại.'],
  ['Đơn hàng có thu tiền và giao hàng thật không?', 'Đây là website đồ án. Đặt hàng, phí giao hàng và trạng thái đơn được mô phỏng để bạn trải nghiệm luồng mua sắm; không có khoản thanh toán hoặc giao hàng thực tế.'],
];

/** Where to reach the shop (illustrative: a thesis demo; said so on the page) and the quick self-help links. */
// Hotlines, email and places come from Cài đặt › Cửa hàng (plan 2026-12-05-admin-backlog-m, #27).
const channels = (store: StoreInfo): [icon: string, title: string, lines: string[]][] => [
  ['headset', 'Hotline', store.stores.map(s => `${s.phone} (${s.city})`)],
  ['mail', 'Email', [store.email]],
  ['pin', 'Cửa hàng', store.stores.map(s => s.address)],
  ['clock', 'Giờ mở cửa', ['9:00 – 21:30, mỗi ngày']],
];
const HELP: [href: string, title: string, text: string][] = [
  ['/don-hang', 'Đơn hàng của tôi', 'Xem trạng thái và hủy đơn'],
  ['/thong-tin/giao-hang', 'Giao hàng & đổi trả', 'Phí giao, thời gian, đổi trong 30 ngày'],
  ['/thong-tin/kich-thuoc', 'Hướng dẫn kích thước', 'Bảng số đo và cách đo'],
  ['/tai-khoan', 'Tài khoản', 'Đăng nhập, quên mật khẩu'],
];

export function ContactPage() {
  usePageReady(true, '/lien-he');
  const store = useStoreInfo();
  // A link to the questions (/lien-he#cau-hoi, from the footer) lands on them once the page is drawn.
  useEffect(() => {
    if (!window.location.hash) return;
    const timer = window.setTimeout(() => document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({ block: 'start' }), 60);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="contact-page container">
      <div className="page-crumb"><Breadcrumb label="Liên hệ" /></div>
      <header className="contact-head">
        <div className="contact-head-copy">
          <span className="small-label">Liên hệ</span>
          <h1 className="page-mono-title"><MonoTitle title="Luôn ở đây cùng bạn" /></h1>
          <p>Cần tư vấn size, hỏi về đơn hàng hay chỉ muốn góp ý? Gửi tin nhắn cho HỲ.MA, hoặc xem nhanh các câu trả lời bên dưới.</p>
        </div>
        <div className="contact-photo"><Img src="/static/images/editorial-contact.jpg" alt="Người mẫu ngồi ghế mây trên cát, nắng chiếu bóng lá cọ lên tường" sizes="(max-width: 900px) 100vw, 50vw" /></div>
      </header>

      <div className="contact-grid">
        <aside className="contact-channels" aria-label="Thông tin liên hệ">
          {channels(store).map(([icon, title, lines]) => (
            <div key={title} className="contact-channel">
              <span className="contact-icon" aria-hidden="true"><Icon name={icon} /></span>
              <div><b>{title}</b>{lines.map(line => <span key={line}>{line}</span>)}</div>
            </div>
          ))}
          <p className="contact-illustrative">Địa chỉ, số điện thoại và email mang tính minh họa (website đồ án). Tin nhắn gửi qua biểu mẫu thì đến thật tới quản trị viên.</p>
        </aside>
        <section className="contact-form-card" aria-labelledby="contact-form-title">
          <h2 id="contact-form-title">Gửi tin nhắn</h2>
          <ContactForm />
        </section>
      </div>

      <section className="contact-help" aria-labelledby="contact-help-title">
        <span className="small-label">Hỗ trợ</span>
        <h2 id="contact-help-title">Tự tra cứu nhanh</h2>
        <div className="contact-help-grid">
          {HELP.map(([href, title, text]) => <A key={href} href={href}><b>{title}</b><span>{text}</span><Icon name="arrow" /></A>)}
        </div>
      </section>

      <section className="contact-faq" id="cau-hoi" aria-labelledby="contact-faq-title">
        <div className="contact-faq-head">
          <span className="small-label">Giải đáp</span>
          <h2 id="contact-faq-title">Câu hỏi thường gặp</h2>
          <p>Những điều khách hay hỏi nhất về kích thước, gợi ý và đơn hàng.</p>
          <a href="#contact-form-title" className="underlined" onClick={event => { event.preventDefault(); document.getElementById('contact-form-title')?.scrollIntoView({ behavior: motionAllowed() ? 'smooth' : 'auto', block: 'center' }); }}>Chưa thấy câu trả lời? Gửi tin nhắn <Icon name="arrow-up" /></a>
        </div>
        <div className="faq-list">
          {FAQ.map(([question, answer]) => (
            <details key={question} className="faq-item"><summary>{question}<span>+</span></summary><div className="accordion-content"><p>{answer}</p></div></details>
          ))}
        </div>
      </section>
    </div>
  );
}
