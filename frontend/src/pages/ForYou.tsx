import { BrandFlower } from '../components/BrandFlower';
import { useMemo, useState } from 'react';
import { RingStage } from '../components/Stages';
import { allow3D } from '../three/support';
import { useLocation } from 'react-router';
import { api } from '../api';
import { A, Breadcrumb, EmptyState, LoadError, ProductGrid, REC_SOURCES, type RecSource, RecSourceTag, Skeletons } from '../components/common';
import { Img } from '../components/Img';
import { MuseExplainer, StyleQuiz } from '../components/modals';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { colorHex, formatDate, money, motionAllowed } from '../format';
import { guestPreferences, preferenceQuery } from '../guestPrefs';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { recentlyViewed, visitorId, type Tracking } from '../track';
import type { RecHistory, Recommendations } from '../types';

// "als" is served by the API and measured in the admin evaluation, but is not offered as a shopper-facing mode.
// Each mode names its technique, so behaviour (CF), image/text closeness (CLIP) and their mix (Hybrid) are told apart.
const MODES: [string, string, string, string][] = [
  ['hybrid', 'sparkles', 'Kết hợp · Hybrid', 'Hành vi của bạn và hình ảnh sản phẩm'],
  ['collaborative', 'heart', 'Theo hành vi · CF', 'Điều người giống bạn đã xem, lưu, mua'],
  ['clip', 'eye', 'Theo hình ảnh · CLIP', 'Dáng, màu, chất liệu gần món bạn thích'],
];
const METHOD_SOURCE: Record<string, RecSource> = { hybrid: 'hybrid', clip: 'clip' };
const LOGGED_SOURCE = (method: string): RecSource => (method === 'popular' || method === 'preferences' ? method : METHOD_SOURCE[method] ?? 'cf');
const SIZES = ['S', 'M', 'L', 'XL', 'Freesize'];
const BUDGETS: [string, string][] = [['700000', 'Dưới 700.000đ'], ['1000000', 'Dưới 1.000.000đ'], ['1500000', 'Dưới 1.500.000đ']];

function RecommendationHistory() {
  const { data, error, reload } = useAsync(() => api<RecHistory>('/recommendations/history?k=12'), []);
  if (error) return <LoadError what="lịch sử gợi ý" error={error} onRetry={reload} />;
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

/**
 * The three editorial photos fanned out in the hero (owner's pictures, 09/11/2026; cropped to 4:5 in
 * app/static/images/muse-edit-*.jpg). They set the mood only: not products, so no price, and they are labelled
 * "CẢM HỨNG", not "TUYỂN CHỌN". Each one scrolls to the real list below.
 */
const MUSE_EDIT = [
  { src: '/static/images/muse-edit-dress.jpg', name: 'Đầm voan lụa bay', note: 'Mềm, nhẹ, chuyển động' },
  { src: '/static/images/muse-edit-coat.jpg', name: 'Áo khoác dạ thắt đai', note: 'Tối giản, vượt mùa' },
  { src: '/static/images/muse-edit-bag.jpg', name: 'Túi da rút dây', note: 'Điểm nhấn nhỏ' },
];

function MusePortrait({ index, onOpen }: { index: number; onOpen: () => void }) {
  const photo = MUSE_EDIT[index];
  return (
    <a className={`muse-portrait muse-portrait-${index} muse-edit-portrait`} href="#muse-selection" aria-label={`${photo.name}: xem tuyển chọn của bạn`}
      onClick={event => { event.preventDefault(); onOpen(); }}>
      <span className="muse-portrait-index">0{index + 1} / CẢM HỨNG</span>
      <Img src={photo.src} alt={photo.name} width={480} height={600} loading="eager" sizes="(max-width: 900px) 40vw, 300px" />
      <div className="muse-portrait-caption"><span>{photo.name}</span><b>{photo.note}</b></div>
      <span className="muse-portrait-arrow"><Icon name="arrow-diagonal" /></span>
    </a>
  );
}

/**
 * "Dành riêng cho bạn". The 06/11 look (dark hero with three picks, the style card), restored 08/11/2026; under it,
 * products first: a short head, a plain status (personal or not, and why), the method tabs and
 * filters, then the grid with "Không quan tâm". A guest who has viewed something gets suggestions from this browsing
 * session; anyone else without history gets popular designs, labelled as such. The 3D ring shows the first picks below.
 */
export default function ForYou() {
  const { search } = useLocation();
  const { user, go, showModal } = useApp();
  const openQuick = useQuickView();
  const params = new URLSearchParams(search);
  // Without an explicit choice the page asks for "auto": the server picks hybrid, or the shopper's arm when an A/B test runs.
  const requested = params.get('method') || 'auto';
  const gender = params.get('gender') || '';
  const max = params.get('max_price') || '';
  const color = params.get('color') || '';
  const size = params.get('size') || '';
  const [recent] = useState(recentlyViewed);
  // A guest with views in this browser and no filters: suggestions from the session, honest about being session-based.
  const sessionMode = !user && requested === 'auto' && recent.length > 0 && !gender && !max && !color && !size;
  const { data, error, reload, loading } = useAsync(
    () => (sessionMode
      ? api<Recommendations>(`/recommendations/session?k=12&ids=${recent.join(',')}&visitor=${visitorId()}`)
      : api<Recommendations>(`/recommendations/${requested}?k=18&gender=${encodeURIComponent(gender)}&color=${encodeURIComponent(color)}&size=${encodeURIComponent(size)}${max ? '&max_price=' + max : ''}&visitor=${visitorId()}${preferenceQuery(!!user)}`)),
    [requested, gender, max, color, size, user?.id, sessionMode],
  );
  const method = data?.method || (requested === 'auto' ? 'hybrid' : requested);
  const tracking = useMemo<Tracking>(() => (sessionMode ? { slot: 'session', method: 'session' } : { slot: requested === 'auto' ? 'for_you' : 'pick', method }), [requested, method, sessionMode]);
  const [ring3D] = useState(allow3D);
  const [showRing, setShowRing] = useState(false);
  usePageReady(!!data || !!error, '/danh-rieng-cho-ban' + search);

  function updateQuery(changes: Record<string, string>) {
    const next = new URLSearchParams(window.location.search);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    go(window.location.pathname + (next.size ? '?' + next : ''), { scroll: false });
  }

  // A guest's quiz answers live in this browser; re-read after the quiz so the summary and the list agree.
  const [guestAnswers, setGuestAnswers] = useState(guestPreferences);
  const prefs = user?.preferences || guestAnswers;
  const firstName = user?.full_name.split(' ')[0] || '';
  const personalized = !!user && data?.status === 'personalized';
  const session = sessionMode && data?.status === 'session';
  // No history yet, but quiz answers: the popularity list re-ordered by them, never called "from your history".
  const chosen = data?.status === 'preferences';
  const source: RecSource = personalized ? METHOD_SOURCE[method] ?? 'cf' : session ? 'session' : chosen ? 'preferences' : 'popular';
  const prefSummary = [prefs.gender, prefs.style, prefs.color].filter(Boolean).join(' · ');
  const quiz = () => showModal(<StyleQuiz onDone={() => { setGuestAnswers(guestPreferences()); reload(); }} />, true);
  const filtered = !!(gender || max || color || size);
  const toSelection = () => document.getElementById('muse-selection')?.scrollIntoView({ behavior: motionAllowed() ? 'smooth' : 'instant', block: 'start' });
  // The status box's buttons: the quiz unless the list is already personal, sign-in for guests.
  const statusActions = (personal: boolean, picked: boolean) => (
    <>
      {!personal && <button type="button" className="button outline small" onClick={quiz}>{picked ? 'Đổi sở thích' : 'Kể NÉRA nghe gu của bạn'}</button>}
      {!user && <A className="button outline small" href="/tai-khoan">Đăng nhập để cá nhân hóa</A>}
    </>
  );

  return (
    <section className="container page-space muse-page foryou-page">
      <Breadcrumb label="Dành riêng cho bạn" />
      <section className="for-you-hero muse-hero" aria-label="Tuyển chọn phong cách cá nhân">
        <div className="muse-hero-copy">
          <div className="muse-kicker"><span><Icon name="sparkles" /> {personalized ? `TUYỂN CHỌN RIÊNG CỦA ${firstName.toUpperCase()}` : session ? 'THEO NHỮNG MÓN BẠN VỪA XEM' : chosen ? 'THEO SỞ THÍCH BẠN CHỌN' : 'GỢI Ý CÁ NHÂN HÓA'}</span><i>NÉRA / {personalized ? 'PHIÊN BẢN CÁ NHÂN' : 'ĐANG CHỜ TÍN HIỆU CỦA BẠN'}</i></div>
          <span className="muse-intro-line">Giữa hàng trăm lựa chọn, có những điều rất riêng.</span>
          <h1>{user ? <><span className="muse-title-lead">Một chút cảm hứng</span><br />cho <em>{firstName}.</em></> : <>Gu của bạn.<br /><em>Một phiên bản riêng.</em></>}</h1>
          <p>{personalized ? 'Những thiết kế được chọn từ các món bạn đã xem, lưu và mua. Không hợp gu? Bấm “Không quan tâm”, món đó sẽ không được gợi ý lại.'
            : chosen ? 'Bạn chưa có lượt xem, lưu hoặc mua nào, nên NÉRA bắt đầu từ sở thích bạn đã chọn. Xem hoặc lưu vài món, gợi ý sẽ chuyển sang dựa trên lịch sử của bạn.'
            : 'Không cần chạy theo một khuôn mẫu. Xem vài thiết kế để bắt đầu: NÉRA chỉ cá nhân hóa khi đã có lịch sử của bạn, và luôn ghi rõ khi chưa cá nhân hóa.'}</p>
          <div className="muse-hero-actions">
            <a href="#muse-selection" className="button muse-primary" data-muse-scroll onClick={event => {
              event.preventDefault();
              toSelection();
            }}>Khám phá tuyển chọn <Icon name="arrow" /></a>
            <button type="button" className="muse-preference-link" data-studio-action="quiz" onClick={quiz}><Icon name="settings" /> {prefs.style ? 'Làm mới gu của tôi' : 'Tìm gu của tôi'}</button>
          </div>
          <div className="muse-personal-signature">
            <span>{user ? firstName[0] : <BrandFlower tone="plain" />}</span>
            <p>{personalized ? 'Tuyển chọn từ lịch sử tương tác của bạn' : 'Mỗi lựa chọn là một chút hiểu bạn hơn'}<small>{user ? 'Bạn chọn gu. NÉRA tìm cảm hứng.' : 'Đăng nhập để lưu tủ đồ phong cách của bạn.'}</small></p>
            <i aria-hidden="true"><BrandFlower tone="plain" /></i>
          </div>
        </div>
        <div className="muse-gallery" aria-label="Một vài thiết kế từ tuyển chọn">
          <div className="muse-orbit orbit-a" /><div className="muse-orbit orbit-b" />
          <span className="muse-spark muse-spark-two" aria-hidden="true"><BrandFlower tone="plain" /></span>
          <span className="muse-gallery-note">MỘT CHÚT CẢM HỨNG.<br />MỘT PHIÊN BẢN RẤT BẠN.</span>
          {MUSE_EDIT.map((photo, i) => <MusePortrait key={photo.src} index={i} onOpen={toSelection} />)}
          <div className="muse-curated-seal"><span>ĐƯỢC CHỌN</span><b>bằng gu.</b><span>NÉRA</span></div>
        </div>
      </section>
      <div className="muse-style-pass">
        <span className="style-pass-title"><Icon name="user" /> THẺ PHONG CÁCH <i>của {user ? firstName : 'bạn'}</i></span>
        <div><small>GU BẠN ĐÃ CHỌN</small><b>{prefs.style || 'Đang khám phá'}</b></div>
        <div><small>{max ? 'GIỚI HẠN ĐANG LỌC' : 'NGÂN SÁCH THAM KHẢO'}</small><b>{max ? money(+max) : prefs.budget ? money(prefs.budget) : 'Tự do lựa chọn'}</b></div>
        <div><small>TRONG TUYỂN CHỌN NÀY</small><b>{data ? data.items.length : '…'} <span>thiết kế</span></b></div>
        <button type="button" data-studio-action="quiz" aria-label="Chỉnh sửa sở thích phong cách" onClick={quiz}><Icon name="settings" /><span>Điều chỉnh</span></button>
      </div>
      <div className="muse-selection-heading">
        <div><span className="small-label">BẠN CÓ THỂ SẼ YÊU NHỮNG ĐIỀU NÀY</span><h2>Một góc riêng, <em>đúng gu bạn.</em></h2></div>
        <div className="foryou-actions">
          <button type="button" className="button outline small" onClick={reload} disabled={loading}><Icon name="return" /> Làm mới</button>
          <button type="button" className="muse-how-link" data-muse-about onClick={() => showModal(<MuseExplainer />, true, 'Cách NÉRA gợi ý phong cách')}><Icon name="sparkles" /> NÉRA chọn cho bạn thế nào?</button>
        </div>
      </div>

      {data ? (
        <div className={`rec-status ${personalized || session ? 'is-personal' : 'is-fallback'}`} role="status">
          <span className="rec-status-mark" aria-hidden="true"><Icon name={personalized ? 'sparkles' : session ? 'eye' : chosen ? 'settings' : 'heart'} /></span>
          <div>
            <b>{personalized ? 'Đã cá nhân hóa từ lịch sử của bạn' : session ? 'Theo những món bạn vừa xem' : chosen ? 'Dựa trên sở thích bạn chọn' : 'Chưa cá nhân hóa'}</b>
            <p>{personalized ? REC_SOURCES[source].hint
              : session ? `${REC_SOURCES.session.hint} Bạn chưa đăng nhập nên NÉRA không dùng lịch sử tài khoản.`
              : chosen ? `${REC_SOURCES.preferences.hint}${prefSummary ? ` Sở thích hiện tại: ${prefSummary}.` : ''}`
              : !user ? 'Bạn chưa đăng nhập, nên đây là những thiết kế được quan tâm nhiều, giống nhau với mọi người. Chọn sở thích để xếp lại danh sách, hoặc xem vài món để nhận gợi ý theo phiên.'
              : `Bạn chưa có đủ lượt xem, lưu hoặc mua để NÉRA hiểu gu. Đây là những thiết kế được quan tâm nhiều${prefs.style ? `, ưu tiên phong cách “${prefs.style}” bạn đã chọn` : ''}.`}
              {!sessionMode && method !== 'collaborative' && !data.clip_ready ? ' Phần hình ảnh (CLIP) đang chờ được chuẩn bị.' : ''}
            </p>
          </div>
          {statusActions(personalized || session, chosen)}
        </div>
      ) : !error && (
        // Same box while the answer is on its way, so the controls below do not jump down when it arrives (CLS).
        // It names no source yet: whether the list is personal is only known from the server's answer.
        <div className="rec-status is-fallback is-pending">
          <span className="rec-status-mark" aria-hidden="true"><Icon name="sparkles" /></span>
          <div>
            <b>Đang chuẩn bị gợi ý</b>
            <p>NÉRA đang chọn thiết kế cho bạn và sẽ ghi rõ danh sách này dựa trên gì: lịch sử của bạn, những món bạn vừa xem, sở thích bạn chọn hay mức độ được quan tâm.</p>
          </div>
          {statusActions(!!user || sessionMode, !!prefSummary)}
        </div>
      )}

      {!sessionMode && (
        <div className="foryou-controls">
          <div className="product-tabs muse-modes" aria-label="Chọn cách gợi ý">
            {MODES.map(([m, icon, title, description]) => (
              <button key={m} className={`tab-button muse-mode ${method === m ? 'active' : ''}`} data-method={m} aria-pressed={method === m} onClick={() => updateQuery({ method: m })}>
                <span className="muse-mode-icon"><Icon name={icon} /></span><span><b>{title}</b><small>{description}</small></span>
              </button>
            ))}
          </div>
          <div className="foryou-filters" aria-label="Lọc gợi ý">
            <label><span>Dành cho</span><select value={gender} onChange={event => updateQuery({ gender: event.target.value })}><option value="">Tất cả</option>{['Nữ', 'Nam', 'Unisex', 'Phụ kiện'].map(v => <option key={v}>{v}</option>)}</select></label>
            <label><span>Màu</span><select value={color} onChange={event => updateQuery({ color: event.target.value })}><option value="">Mọi màu</option>{Object.keys(colorHex).map(v => <option key={v}>{v}</option>)}</select></label>
            <label><span>Size còn hàng</span><select value={size} onChange={event => updateQuery({ size: event.target.value })}><option value="">Mọi size</option>{SIZES.map(v => <option key={v}>{v}</option>)}</select></label>
            <label><span>Giá</span><select value={max} onChange={event => updateQuery({ max_price: event.target.value })}><option value="">Mọi mức giá</option>{BUDGETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            {filtered && <button type="button" className="filter-clear" onClick={() => updateQuery({ gender: '', color: '', size: '', max_price: '' })}>Xóa bộ lọc</button>}
          </div>
        </div>
      )}

      <section className="muse-selection" id="muse-selection" aria-label="Thiết kế được gợi ý" aria-busy={loading || undefined}>
        {error && !data && (
          <div className="rec-error" role="alert">
            <p><b>Chưa tải được gợi ý.</b> {(error as Error).message} Danh sách sản phẩm vẫn xem được ở <A href="/san-pham" className="underlined">Bộ sưu tập</A>.</p>
            <button type="button" className="button primary small" onClick={reload}>Thử lại</button>
          </div>
        )}
        {!data && !error && <Skeletons n={6} />}
        {data && (data.items.length
          ? <ProductGrid items={data.items} reason={personalized || session || chosen} source={source} feedback={personalized || session || chosen} tracking={tracking} onQuick={openQuick} />
          : <EmptyState title={filtered ? 'Không có gợi ý khớp bộ lọc' : 'Chưa có gợi ý nào'} description={filtered ? 'Thử bỏ bớt màu, size hoặc mức giá.' : 'Xem vài thiết kế trong bộ sưu tập để bắt đầu.'}
              button={filtered ? '' : 'Khám phá bộ sưu tập'} icon="sparkles" />)}
        {data && !data.items.length && filtered && <button type="button" className="button outline" onClick={() => updateQuery({ gender: '', color: '', size: '', max_price: '' })}>Xóa bộ lọc</button>}
      </section>

      {ring3D && data && data.items.length >= 3 && (
        <section className="muse-hero foryou-showcase" aria-label="Trưng bày 3D các thiết kế đầu danh sách">
          <div className="foryou-showcase-copy"><span className="small-label">TRƯNG BÀY 3D · TÙY CHỌN</span><h2>Ngắm {Math.min(9, data.items.length)} thiết kế đầu <em>trên vòng xoay.</em></h2>
            <p>Cùng danh sách và cùng thứ tự với lưới ở trên. Vòng xoay chỉ được tải khi bạn mở; kéo để xoay, bấm vào một món để xem chi tiết.</p>
            <button type="button" className="button outline small" aria-expanded={showRing} onClick={() => setShowRing(v => !v)}>{showRing ? 'Đóng trưng bày 3D' : 'Mở trưng bày 3D'}</button></div>
          {showRing && <div className="muse-gallery has-ring"><RingStage products={data.items.slice(0, 9)} /></div>}
        </section>
      )}

      {user && <RecommendationHistory />}
      <div className="muse-closing">
        <span className="muse-closing-mark" aria-hidden="true"><BrandFlower tone="plain" /></span>
        <div><h3>Gu của bạn luôn có thể thay đổi.</h3><p>Thử một điều mới. Lưu một thiết kế bạn yêu. Chúng mình sẽ tiếp tục lắng nghe.</p></div>
        <button className="button outline round" data-studio-action="quiz" onClick={quiz}>Kể thêm về gu của tôi <Icon name="arrow" /></button>
      </div>
    </section>
  );
}
