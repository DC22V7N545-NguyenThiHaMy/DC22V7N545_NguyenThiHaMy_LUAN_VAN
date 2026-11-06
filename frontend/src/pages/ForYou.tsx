import { useMemo, useRef, useState } from 'react';
import { RingStage } from '../components/Stages';
import { use3D } from '../three/support';
import { useLocation } from 'react-router';
import { api } from '../api';
import { A, Breadcrumb, EmptyState, ErrorState, ProductGrid, RecSourceTag, REC_SOURCES, type RecSource } from '../components/common';
import { Img } from '../components/Img';
import { MuseExplainer, StyleQuiz } from '../components/modals';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { formatDate, money, motionAllowed } from '../format';
import { useAsync } from '../hooks/useAsync';
import { useEditorialMotion } from '../hooks/useEditorialMotion';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { visitorId, type Tracking } from '../track';
import type { Product, RecHistory, Recommendations } from '../types';

// "als" is served by the API and measured in the admin evaluation, but is not offered as a shopper-facing mode.
// Each mode names its technique, so behaviour (CF), image/text closeness (CLIP) and their mix (Hybrid) are told apart.
const MODES: [string, string, string, string][] = [
  ['hybrid', 'sparkles', 'Kết hợp · Hybrid', 'Hành vi của bạn và hình ảnh sản phẩm, xếp hạng chung'],
  ['collaborative', 'heart', 'Theo hành vi · CF', 'Điều người có lịch sử giống bạn đã xem, lưu, mua'],
  ['clip', 'eye', 'Theo hình ảnh · CLIP', 'Dáng, màu, chất liệu gần món bạn quan tâm'],
];
const METHOD_SOURCE: Record<string, RecSource> = { hybrid: 'hybrid', clip: 'clip' };
const pct = (value: number) => `${Math.round(value * 100)}%`;
const LOGGED_SOURCE = (method: string): RecSource => (method === 'popular' ? 'popular' : METHOD_SOURCE[method] ?? 'cf');

/** What NÉRA recommended to this shopper lately, and by which method: the same labels as the cards above. */
function RecommendationHistory() {
  const { data } = useAsync(() => api<RecHistory>('/recommendations/history?k=12'), []);
  if (!data?.items.length) return null;
  return (
    <details className="rec-history">
      <summary><span><b>Lịch sử gợi ý của bạn</b><small>{data.items.length} thiết kế gần nhất NÉRA đã gợi ý, kèm cách gợi ý</small></span><Icon name="arrow" /></summary>
      <ul>
        {data.items.map(p => (
          <li key={p.id}>
            <A href={`/san-pham/${p.id}`} className="rec-history-photo" tabIndex={-1} aria-hidden="true"><Img src={p.thumbnail} alt="" width={72} height={96} sizes="72px" /></A>
            <div>
              <A href={`/san-pham/${p.id}`} className="rec-history-name">{p.name}</A>
              <span className="rec-history-meta">{money(p.price)} · {formatDate(p.recommended_at)}</span>
              <RecSourceTag source={LOGGED_SOURCE(p.method)} />
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

function MusePortrait({ product, index }: { product: Product; index: number }) {
  return (
    <A className={`muse-portrait muse-portrait-${index} ${product.thumbnail.includes('/catalog-') ? 'muse-catalog-portrait' : ''}`.trim()} href={`/san-pham/${product.id}`} aria-label={`Xem ${product.name}`}>
      <span className="muse-portrait-index">0{index + 1} / TUYỂN CHỌN</span>
      <Img src={product.thumbnail} alt={product.name} width={380} height={510} loading="eager" sizes="(max-width: 900px) 40vw, 300px" />
      <div className="muse-portrait-caption"><span>{product.name}</span><b>{money(product.price)}</b></div>
      <span className="muse-portrait-arrow"><Icon name="arrow-diagonal" /></span>
    </A>
  );
}

export default function ForYou() {
  const { search } = useLocation();
  const { user, go, showModal } = useApp();
  const openQuick = useQuickView();
  const params = new URLSearchParams(search);
  // Without an explicit choice the page asks for "auto": the server picks hybrid, or the shopper's arm when an A/B test runs.
  const requested = params.get('method') || 'auto';
  const gender = params.get('gender') || '';
  const max = params.get('max_price') || '';
  const { data, error } = useAsync(
    () => api<Recommendations>(`/recommendations/${requested}?k=18&gender=${encodeURIComponent(gender)}${max ? '&max_price=' + max : ''}&visitor=${visitorId()}`),
    [requested, gender, max, user?.id],
  );
  const method = data?.method || (requested === 'auto' ? 'hybrid' : requested);
  // Explicit choices are logged under their own method name and stay outside the A/B comparison.
  const tracking = useMemo<Tracking>(() => ({ slot: requested === 'auto' ? 'for_you' : 'pick', method }), [requested, method]);
  const hero = useRef<HTMLElement>(null);
  const [ring3D] = useState(use3D);
  useEditorialMotion(hero, '.muse-kicker,.muse-intro-line,.muse-hero h1,.muse-hero-copy>p,.muse-hero-actions,.muse-personal-signature,.muse-portrait', [data]);
  usePageReady(!!data, '/danh-rieng-cho-ban' + search);

  function updateQuery(changes: Record<string, string>) {
    const next = new URLSearchParams(window.location.search);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    go(window.location.pathname + (next.size ? '?' + next : ''), { scroll: false });
  }

  if (error) return <ErrorState error={error} />;
  if (!data) return null;

  const prefs = user?.preferences || {};
  const firstName = user?.full_name.split(' ')[0] || '';
  const personalized = !!user && data.status === 'personalized';
  // A fallback list is the same for everyone: it is labelled "popular", never as a personal pick.
  const source: RecSource = personalized ? METHOD_SOURCE[method] ?? 'cf' : 'popular';
  const moodItems = data.items.slice(0, 3);
  const gu = prefs.style || 'Đang khám phá';
  const budget = max ? money(+max) : prefs.budget ? money(prefs.budget) : 'Tự do lựa chọn';
  const quiz = () => showModal(<StyleQuiz />, true);

  return (
    <section className="container page-space muse-page">
      <Breadcrumb label="Dành riêng cho bạn" />
      <section ref={hero} className="for-you-hero muse-hero" aria-label="Tuyển chọn phong cách cá nhân">
        <div className="muse-hero-copy">
          <div className="muse-kicker"><span><Icon name="sparkles" /> {personalized ? `TUYỂN CHỌN RIÊNG CỦA ${firstName.toUpperCase()}` : 'GỢI Ý CÁ NHÂN HÓA'}</span><i>NÉRA / {personalized ? 'PHIÊN BẢN CÁ NHÂN' : 'ĐANG CHỜ TÍN HIỆU CỦA BẠN'}</i></div>
          <span className="muse-intro-line">Giữa hàng trăm lựa chọn, có những điều rất riêng.</span>
          <h1>{user ? <><span className="muse-title-lead">Một chút cảm hứng</span><br />cho <em>{firstName}.</em></> : <>Gu của bạn.<br /><em>Một phiên bản riêng.</em></>}</h1>
          <p>{personalized
            ? 'Từ những thiết kế bạn dừng lại ngắm, những món bạn lưu và những lựa chọn bạn yêu — chúng mình gom thành một góc cảm hứng dành riêng cho bạn.'
            : user
              ? 'Từ một vài điều bạn yêu, chúng mình bắt đầu một câu chuyện phong cách. Khám phá và lưu lại thiết kế đầu tiên để tủ đồ ngày càng hiểu gu của bạn.'
              : 'Không cần chạy theo một khuôn mẫu. Chọn vài điều bạn thích, khám phá một chút — để mỗi lựa chọn đều mang dấu ấn của bạn.'}</p>
          <div className="muse-hero-actions">
            <a href="#muse-selection" className="button muse-primary" data-muse-scroll onClick={event => {
              event.preventDefault();
              document.getElementById('muse-selection')?.scrollIntoView({ behavior: motionAllowed() ? 'smooth' : 'instant', block: 'start' });
            }}>Khám phá tuyển chọn <Icon name="arrow" /></a>
            <button className="muse-preference-link" data-studio-action="quiz" onClick={quiz}><Icon name="settings" /> {prefs.style ? 'Làm mới gu của tôi' : 'Tìm gu của tôi'}</button>
          </div>
          <div className="muse-personal-signature">
            <span>{user ? firstName[0] : '✧'}</span>
            <p>{personalized ? 'Tuyển chọn từ lịch sử tương tác của bạn' : 'Mỗi lựa chọn là một chút hiểu bạn hơn'}<small>{user ? 'Bạn chọn gu. NÉRA tìm cảm hứng.' : 'Đăng nhập để lưu tủ đồ phong cách của bạn.'}</small></p>
            <i>✳</i>
          </div>
        </div>
        <div className={`muse-gallery ${ring3D && data.items.length >= 3 ? 'has-ring' : ''}`.trim()} aria-label="Một vài thiết kế từ tuyển chọn">
          <div className="muse-orbit orbit-a" /><div className="muse-orbit orbit-b" />
          <span className="muse-spark muse-spark-one">✧</span><span className="muse-spark muse-spark-two">✳</span>
          <span className="muse-gallery-note">MỘT CHÚT CẢM HỨNG.<br />MỘT PHIÊN BẢN RẤT BẠN.</span>
          {ring3D && data.items.length >= 3
            ? <RingStage products={data.items.slice(0, 9)} />
            : moodItems.length ? moodItems.map((p, i) => <MusePortrait key={p.id} product={p} index={i} />) : <Img className="muse-empty-art" src="/static/images/wardrobe.jpg" alt="Một tủ đồ đầy cảm hứng" sizes="(max-width: 900px) 100vw, 50vw" />}
          <div className="muse-curated-seal"><span>ĐƯỢC CHỌN</span><b>bằng gu.</b><span>NÉRA</span></div>
        </div>
      </section>
      <div className="muse-style-pass">
        <span className="style-pass-title"><Icon name="user" /> THẺ PHONG CÁCH <i>của {user ? firstName : 'bạn'}</i></span>
        <div><small>GU BẠN ĐÃ CHỌN</small><b>{gu}</b></div>
        <div><small>{max ? 'GIỚI HẠN ĐANG LỌC' : 'NGÂN SÁCH THAM KHẢO'}</small><b>{budget}</b></div>
        <div><small>TRONG TUYỂN CHỌN NÀY</small><b>{data.items.length} <span>thiết kế</span></b></div>
        <button data-studio-action="quiz" aria-label="Chỉnh sửa sở thích phong cách" onClick={quiz}><Icon name="settings" /><span>Điều chỉnh</span></button>
      </div>
      <section className="muse-selection" id="muse-selection">
        <div className="muse-selection-heading">
          <div><span className="small-label">BẠN CÓ THỂ SẼ YÊU NHỮNG ĐIỀU NÀY</span><h2>Một góc riêng, <em>đúng gu bạn.</em></h2></div>
          <button className="muse-how-link" data-muse-about onClick={() => showModal(<MuseExplainer />, true, 'Cách NÉRA gợi ý phong cách')}><Icon name="sparkles" /> NÉRA chọn cho bạn thế nào?</button>
        </div>
        <div className="recommendation-controls muse-controls">
          <div className="product-tabs muse-modes" aria-label="Chọn góc nhìn gợi ý">
            {MODES.map(([m, icon, title, description], i) => (
              <button key={m} className={`tab-button muse-mode ${method === m ? 'active' : ''}`} data-method={m} aria-pressed={method === m} onClick={() => updateQuery({ method: m })}>
                <span className="muse-mode-icon"><Icon name={icon} /></span><span><b>{title}</b><small>{description}</small></span><i>0{i + 1}</i>
              </button>
            ))}
          </div>
        </div>
        <div className={`rec-status ${personalized ? 'is-personal' : 'is-fallback'}`} role="status">
          <span className="rec-status-mark" aria-hidden="true"><Icon name={personalized ? 'sparkles' : 'heart'} /></span>
          <div>
            <b>{personalized ? 'Đã cá nhân hóa từ lịch sử của bạn' : 'Chưa cá nhân hóa'}</b>
            <p>{personalized
              ? REC_SOURCES[source].hint
              : !user
                ? 'Bạn chưa đăng nhập, nên đây là những thiết kế được quan tâm nhiều — giống nhau với mọi người, không phải gợi ý riêng.'
                : `Bạn chưa có đủ lượt xem, lưu hoặc mua để NÉRA hiểu gu. Đây là những thiết kế được quan tâm nhiều${prefs.style ? `, ưu tiên phong cách “${prefs.style}” bạn đã chọn` : ''}.`}
              {personalized && method === 'hybrid' && <> Tỉ trọng lúc này: hành vi {pct(data.effective_alpha)} · hình ảnh {pct(1 - data.effective_alpha)}{data.effective_alpha < data.alpha ? ' (lịch sử còn ít nên nghiêng về hình ảnh)' : ''}.</>}
              {method !== 'collaborative' && !data.clip_ready ? ' CLIP đang chờ được chuẩn bị.' : ''}
            </p>
          </div>
          {!personalized && (user
            ? <button type="button" className="button outline small" onClick={quiz}>Kể NÉRA nghe gu của bạn</button>
            : <A className="button outline small" href="/tai-khoan">Đăng nhập để cá nhân hóa</A>)}
        </div>
        <div className="muse-filter-row">
          <div className="muse-selects">
            <label><Icon name="filter" />
              <select id="recommend-gender" aria-label="Danh mục gợi ý" value={gender} onChange={event => updateQuery({ gender: event.target.value })}>
                <option value="">Tất cả phong cách</option>
                {['Nữ', 'Nam', 'Unisex', 'Phụ kiện'].map(v => <option key={v}>{v}</option>)}
              </select>
            </label>
            <label>
              <select id="recommend-budget" aria-label="Ngân sách" value={max} onChange={event => updateQuery({ max_price: event.target.value })}>
                <option value="">Mọi mức giá</option>
                {[['700000', 'Dưới 700.000đ'], ['1000000', 'Dưới 1.000.000đ'], ['1500000', 'Dưới 1.500.000đ']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="muse-products">
          {data.items.length
            ? <ProductGrid items={data.items} reason source={source} tracking={tracking} onQuick={openQuick} />
            : <EmptyState title="Chừa một khoảng trống cho cảm hứng mới" description="Thử điều chỉnh phong cách hoặc mức giá để khám phá thêm nhé." button="Xem mọi gợi ý" href="/danh-rieng-cho-ban" />}
        </div>
        {user && <RecommendationHistory />}
        <div className="muse-closing">
          <span>✧</span>
          <div><h3>Gu của bạn luôn có thể thay đổi.</h3><p>Thử một điều mới. Lưu một thiết kế bạn yêu. Chúng mình sẽ tiếp tục lắng nghe.</p></div>
          <button className="button outline round" data-studio-action="quiz" onClick={quiz}>Kể thêm về gu của tôi <Icon name="arrow" /></button>
        </div>
      </section>
    </section>
  );
}
