import { api } from '../api';
import { A, Breadcrumb, MonoTitle } from '../components/common';
import { Img } from '../components/Img';
import { useApp } from '../context';
import { STYLES } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { ProductPage } from '../types';

/** What HỲ.MA holds to (owner, 25/11/2026: an "about the shop" page of its own). */
const VALUES: [title: string, text: string][] = [
  ['Tuyển chọn có chủ đích', 'Mỗi thiết kế được chọn vì dễ phối, đúng phom và mặc được lâu, không chạy theo số lượng.'],
  ['Thời trang nữ, trọn vẹn', 'Từ áo, quần, đầm váy đến giày, túi và phụ kiện, đủ để hoàn thiện một bộ trang phục.'],
  ['Gợi ý có lý do', 'Mỗi gợi ý ghi rõ vì sao nó xuất hiện: vì bạn đã xem, vì hình ảnh tương đồng hay vì cả hai.'],
  ['Minh bạch từng con số', 'Giá gốc gạch ngang khi có ưu đãi, tồn kho theo từng size, chính sách đổi trả ghi rõ.'],
];

/** Three mood photos (owner's own, 26/11/2026), each opening the catalogue in its style. */
const MOOD: [src: string, alt: string, style: string][] = [
  ['/static/images/editorial-mood-strapless.jpg', 'Áo cúp ngực đen và quần ống rộng trên nền tường hồng', 'Tối giản'],
  ['/static/images/editorial-mood-blazer.jpg', 'Blazer đen khoác vai, quần satin và túi da nhỏ', 'Thanh lịch'],
  ['/static/images/editorial-mood-runway.jpg', 'Áo khoác da bóng, chân váy ren và áo khoác đỏ rượu trên sàn diễn', 'Cổ điển'],
];

/** How the recommendations work, in the shopper's words (the thesis: collaborative filtering + CLIP + Hybrid). */
const STEPS: [title: string, text: string][] = [
  ['Bạn khám phá', 'Mỗi lượt xem, yêu thích, thêm vào giỏ hay mua giúp HỲ.MA hiểu gu của bạn hơn.'],
  ['HỲ.MA tìm điểm chung', 'Lọc cộng tác tìm những người có gu giống bạn; CLIP đọc hình ảnh để tìm các thiết kế trông tương đồng.'],
  ['Gợi ý dành riêng', 'Hybrid kết hợp hai nguồn, xếp hạng lại và ghi kèm lý do cho từng món trong trang Dành riêng cho bạn.'],
];

export function AboutPage() {
  const { categories } = useApp();
  // Live figures from the shop itself (designs, categories), never typed in by hand; 30 days is the returns policy.
  const { data } = useAsync(() => api<ProductPage>('/products?limit=1'), []);
  usePageReady(true, '/gioi-thieu');
  const stats: [value: string, label: string][] = [
    [data ? String(data.total) : '…', 'thiết kế đang bán'],
    [String(categories.filter(c => c.count !== 0).length || '…'), 'danh mục'],
    ['30', 'ngày đổi trả'],
    [String(STYLES.length), 'phong cách'],
  ];
  return (
    <div className="about-page">
      <div className="container page-crumb"><Breadcrumb label="Giới thiệu" /></div>
      <section className="about-hero container">
        <div className="about-hero-copy">
          <span className="small-label">Về HỲ.MA</span>
          <h1 className="page-mono-title"><MonoTitle title="Khác biệt từ chính bạn" /></h1>
          <p className="about-lead">HỲ.MA là cửa hàng thời trang nữ trực tuyến, nơi tuyển chọn những thiết kế dễ phối, đúng phom và một hệ gợi ý hiểu gu riêng của từng người.</p>
          <p>Chúng mình tin mặc đẹp không phải là mặc giống ai, mà là tìm ra phiên bản tự tin nhất của chính bạn. Vì vậy mỗi trang trên HỲ.MA đều bắt đầu từ bạn: điều bạn xem, điều bạn thích và phong cách bạn chọn.</p>
          <div className="about-actions">
            <A href="/san-pham" className="button primary">Khám phá sản phẩm <Icon name="arrow" /></A>
            <A href="/lien-he" className="button outline">Liên hệ HỲ.MA</A>
          </div>
        </div>
        <div className="about-hero-photo"><Img src="/static/images/editorial-about-hero.jpg" alt="Người mẫu váy đen dáng dài đứng trong nắng, giữa những mảng kiến trúc cong" sizes="(max-width: 900px) 100vw, 50vw" /></div>
      </section>

      <section className="about-stats" aria-label="HỲ.MA trong con số">
        <div className="container">
          {stats.map(([value, label]) => <div key={label}><b>{value}</b><span>{label}</span></div>)}
        </div>
        <p className="container about-stats-note">Số thiết kế và danh mục lấy trực tiếp từ cửa hàng; đổi trả theo chính sách Giao hàng &amp; đổi trả.</p>
      </section>

      <section className="about-story container">
        <div className="about-story-photo"><Img src="/static/images/editorial-about-story.jpg" alt="Người mẫu váy đen thắt đai dựa tường đá cổ trong nắng chiều" sizes="(max-width: 900px) 100vw, 40vw" /></div>
        <div className="about-story-copy">
          <span className="small-label">Câu chuyện</span>
          <h2>Mặc điều bạn yêu, yêu điều bạn mặc</h2>
          <p>HỲ.MA ra đời từ một câu hỏi đơn giản: vì sao mua sắm trực tuyến lại khó tìm đúng món hợp với mình đến vậy? Hàng nghìn sản phẩm, nhưng ít khi có một nơi hiểu bạn thích gì.</p>
          <p>Chúng mình chọn làm ít nhưng kỹ: một tủ đồ nữ gọn gàng theo từng nhóm áo, quần, đầm váy và phụ kiện; nhiều kiểu dáng có sẵn vài màu để bạn chọn; mỗi bộ phối ở mục Phối đồ có thể mua trọn trong một lần.</p>
          <p>Phần còn lại là công nghệ: gợi ý cá nhân hóa và tìm kiếm bằng hình ảnh, để bạn đi từ cảm hứng đến món đồ chỉ trong vài lần chạm.</p>
        </div>
      </section>

      <section className="about-mood container" aria-labelledby="about-mood-title">
        <div className="about-mood-head">
          <span className="small-label">Tinh thần HỲ.MA</span>
          <h2 id="about-mood-title">Ba cách mặc, một tinh thần</h2>
          <p>Ảnh minh họa tinh thần thương hiệu, không phải sản phẩm đang bán. Bấm vào từng ảnh để xem các thiết kế cùng phong cách.</p>
        </div>
        <div className="about-mood-grid">
          {MOOD.map(([src, alt, style]) => (
            <A key={src} href={`/san-pham?style=${encodeURIComponent(style)}`} className="about-mood-item">
              <Img src={src} alt={alt} sizes="(max-width: 600px) 100vw, 33vw" />
              <span>{style} <Icon name="arrow" /></span>
            </A>
          ))}
        </div>
      </section>

      <section className="about-values container" aria-labelledby="about-values-title">
        <span className="small-label">Điều HỲ.MA tin</span>
        <h2 id="about-values-title">Bốn điều chúng mình giữ</h2>
        <ol>
          {VALUES.map(([title, text], i) => <li key={title}><span className="about-index">{String(i + 1).padStart(2, '0')}</span><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
      </section>

      <section className="about-ai" aria-labelledby="about-ai-title">
        <div className="container">
          <div className="about-ai-head">
            <span className="small-label">HỲ.MA AI</span>
            <h2 id="about-ai-title">Gợi ý hiểu gu của bạn</h2>
            <p>Hệ gợi ý của HỲ.MA kết hợp hành vi mua sắm và hình ảnh sản phẩm. Khi bạn chưa có lịch sử, HỲ.MA nói rõ điều đó và bắt đầu từ sở thích bạn chọn.</p>
          </div>
          <ol className="about-steps">
            {STEPS.map(([title, text], i) => <li key={title}><span className="about-index">{String(i + 1).padStart(2, '0')}</span><h3>{title}</h3><p>{text}</p></li>)}
          </ol>
          <div className="about-actions">
            <A href="/danh-rieng-cho-ban" className="button primary">Xem gợi ý dành cho bạn <Icon name="arrow" /></A>
            <A href="/tim-bang-anh" className="button outline">Tìm bằng hình ảnh</A>
          </div>
        </div>
      </section>

      <section className="about-stores container" aria-labelledby="about-stores-title">
        <div>
          <span className="small-label">Ghé thăm HỲ.MA</span>
          <h2 id="about-stores-title">Hệ thống cửa hàng</h2>
          <p>Ghé thử trực tiếp và nhận tư vấn phối đồ tại cửa hàng gần bạn.</p>
          <A href="/lien-he" className="underlined">Liên hệ & giờ mở cửa <Icon name="arrow" /></A>
        </div>
        <address>
          <div><b>HỲ.MA Sài Gòn</b><span>Tầng 2, 125 Hai Bà Trưng, Quận 1, TP. Hồ Chí Minh</span><span>9:00 – 21:30, mỗi ngày</span></div>
          <div><b>HỲ.MA Hà Nội</b><span>45 Tràng Tiền, Quận Hoàn Kiếm, Hà Nội</span><span>9:00 – 21:30, mỗi ngày</span></div>
        </address>
        <p className="about-note">HỲ.MA là website đồ án tốt nghiệp về thời trang và gợi ý cá nhân hóa. Đơn hàng, thanh toán và giao hàng được mô phỏng; địa chỉ cửa hàng và số điện thoại mang tính minh họa.</p>
      </section>
    </div>
  );
}
