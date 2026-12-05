import { useMemo, useState } from 'react';
import { RingStage } from '../components/Stages';
import { allow3D } from '../three/support';
import { useLocation } from 'react-router';
import { api } from '../api';
import { A, Breadcrumb, EmptyState, LoadError, MonoTitle, ProductGrid, REC_SOURCES, type RecSource, RecSourceTag, Skeletons } from '../components/common';
import { Img } from '../components/Img';
import { MuseExplainer, StyleQuiz } from '../components/modals';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { callName, COLOR_CHOICES, formatDate, genderLabel, GENDERS, money, motionAllowed, priceNow } from '../format';
import { guestPreferences, preferenceQuery } from '../guestPrefs';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { recentlyViewed, visitorId, type Tracking } from '../track';
import type { Product, RecHistory, Recommendations } from '../types';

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

interface StyleGroup { style: string; items: Product[]; positions: number[] }
/**
 * The ranked list split by style (owner, 02/12/2026: "Feed sản phẩm cá nhân hóa, nhóm theo phong cách"). A group comes in
 * the order of its best-ranked design and keeps the ranked order inside; styles with a single design share one last group.
 * Each design keeps its rank (positions) for the impression and click log.
 */
export function groupByStyle(items: Product[]): StyleGroup[] {
  const groups = new Map<string, StyleGroup>();
  items.forEach((p, rank) => {
    const style = p.style || 'Khác';
    const group = groups.get(style) ?? { style, items: [], positions: [] };
    group.items.push(p);
    group.positions.push(rank);
    groups.set(style, group);
  });
  const big = [...groups.values()].filter(g => g.items.length > 1);
  const single = [...groups.values()].filter(g => g.items.length === 1);
  const rest: StyleGroup[] = single.length ? [{ style: 'Phong cách khác', items: single.map(g => g.items[0]), positions: single.map(g => g.positions[0]) }] : [];
  return [...big, ...rest];
}
const BUDGETS: [string, string][] = [['700000', 'Dưới 700.000đ'], ['1000000', 'Dưới 1.000.000đ'], ['1500000', 'Dưới 1.500.000đ']];

function RecommendationHistory() {
  const { data, error, reload } = useAsync(() => api<RecHistory>('/recommendations/history?k=12'), []);
  if (error) return <LoadError what="lịch sử gợi ý" error={error} onRetry={reload} />;
  if (!data?.items.length) return null;
  return (
    <details className="rec-history">
      <summary><span><b>Lịch sử gợi ý của bạn</b><small>{data.items.length} thiết kế gần nhất HỲ.MA đã gợi ý, kèm cách gợi ý</small></span><Icon name="arrow" /></summary>
      <ul>
        {data.items.map(p => (
          <li key={p.id}>
            <A href={`/san-pham/${p.id}`} className="rec-history-photo" tabIndex={-1} aria-hidden="true"><Img src={p.thumbnail} alt="" width={72} height={96} sizes="72px" /></A>
            <div>
              <A href={`/san-pham/${p.id}`} className="rec-history-name">{p.name}</A>
              <span className="rec-history-meta">{money(priceNow(p))} · {formatDate(p.recommended_at)}</span>
              <RecSourceTag source={LOGGED_SOURCE(p.method)} />
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * The hero's mood photos as an editor's contact sheet (owner, 29/11/2026: "có chút riêng, có chút sáng tạo", new
 * pictures). The circled frame is in colour, the others in black and white until pointed at, with a red pencil note
 * "rất <tên>." They set the mood only: not products, so no price, and they are labelled "CẢM HỨNG", not "TUYỂN CHỌN".
 * Each frame scrolls to the real list below.
 */
const MUSE_SHEET = [
  { src: '/static/images/journal-mood-linen.jpg', frame: '07A', name: 'Ống rộng & kiến trúc', note: 'Đường thẳng, dáng tự tin' },
  { src: '/static/images/journal-mood-feminine.jpg', frame: '08A', name: 'Đầm xòe hồng phấn', note: 'Nữ tính, có cấu trúc' },
  { src: '/static/images/editorial-mood-strapless.jpg', frame: '09A', name: 'Cúp ngực đen tối giản', note: 'Nắng chiều, bóng đổ mềm' },
];

function MuseContactSheet({ name, onOpen }: { name: string; onOpen: () => void }) {
  const [active, setActive] = useState(0);
  const shown = MUSE_SHEET[active];
  return (
    <div className="muse-sheet">
      <div className="muse-sheet-head"><span>Tờ ảnh số 07 · cảm hứng</span><span>Dành cho {name}</span></div>
      <div className="muse-sheet-strip" onMouseLeave={() => setActive(0)}>
        {MUSE_SHEET.map((photo, i) => (
          <a key={photo.src} className={`muse-frame muse-frame-${i}${i === 0 ? ' is-picked' : ''}`} href="#muse-selection"
            aria-label={`Cảm hứng ${photo.frame}, ${photo.name}: xem tuyển chọn của bạn`}
            onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(0)}
            onClick={event => { event.preventDefault(); onOpen(); }}>
            <span className="muse-frame-edge" aria-hidden="true"><b>▸ {photo.frame}</b><i>HỲ.MA 400</i></span>
            <span className="muse-frame-photo"><Img src={photo.src} alt="" width={480} height={640} loading="eager" sizes="(max-width: 600px) 50vw, 360px" /></span>
            {i === 0 && <>
              <svg className="muse-frame-loop" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength={1} d="M55 3C86 1 103 22 101 51C99 84 79 100 47 98C15 96-2 77 0 47C2 17 21 3 50 5C62 6 70 9 74 12" />
              </svg>
              <span className="muse-sheet-ink" aria-hidden="true">rất {name}.</span>
            </>}
          </a>
        ))}
      </div>
      <div className="muse-sheet-foot">
        <b className="muse-sheet-count">{shown.frame}</b>
        <p><span>{shown.name}</span><small>{shown.note}</small></p>
        <i>{active === 0 ? 'Khung màu = được chọn' : 'Rê chuột để lên màu'}</i>
      </div>
    </div>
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
  const [byStyle, setByStyle] = useState(true);
  const groups = useMemo(() => (data ? groupByStyle(data.items) : []), [data]);
  usePageReady(!!data || !!error, '/danh-rieng-cho-ban' + search);

  function updateQuery(changes: Record<string, string>) {
    const next = new URLSearchParams(window.location.search);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    go(window.location.pathname + (next.size ? '?' + next : ''), { scroll: false });
  }

  // A guest's quiz answers live in this browser; re-read after the quiz so the summary and the list agree.
  const [guestAnswers, setGuestAnswers] = useState(guestPreferences);
  const prefs = user?.preferences || guestAnswers;
  const name = callName(user);   // '' for admin or generated accounts: greet as "bạn"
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
      {!personal && <button type="button" className="button outline small" onClick={quiz}>{picked ? 'Đổi sở thích' : 'Kể HỲ.MA nghe gu của bạn'}</button>}
      {!user && <A className="button outline small" href="/tai-khoan">Đăng nhập để cá nhân hóa</A>}
    </>
  );

  return (
    <section className="container page-space muse-page foryou-page">
      <Breadcrumb label="Dành riêng cho bạn" />
      <section className="for-you-hero muse-hero" aria-label="Tuyển chọn phong cách cá nhân">
        <div className="muse-hero-copy">
          <div className="muse-kicker"><span><Icon name="sparkles" /> {personalized ? `Tuyển chọn riêng của ${name || 'bạn'}` : session ? 'Theo những món bạn vừa xem' : chosen ? 'Theo sở thích bạn chọn' : 'Gợi ý cá nhân hóa'}</span><i>HỲ.MA / {personalized ? 'Phiên bản cá nhân' : 'Đang chờ tín hiệu của bạn'}</i></div>
          <span className="muse-intro-line">Giữa hàng trăm lựa chọn, có những điều rất riêng</span>
          <h1 className="page-mono-title"><MonoTitle title={user ? `Một chút cảm hứng cho ${name || 'bạn'}` : 'Gu của bạn, một phiên bản riêng'} /></h1>
          <p>{personalized ? 'Những thiết kế được chọn từ các món bạn đã xem, lưu và mua. Không hợp gu? Bấm “Không quan tâm”, món đó sẽ không được gợi ý lại.'
            : chosen ? 'Bạn chưa có lượt xem, lưu hoặc mua nào, nên HỲ.MA bắt đầu từ sở thích bạn đã chọn. Xem hoặc lưu vài món, gợi ý sẽ chuyển sang dựa trên lịch sử của bạn.'
            : 'Không cần chạy theo một khuôn mẫu. Xem vài thiết kế để bắt đầu: HỲ.MA chỉ cá nhân hóa khi đã có lịch sử của bạn, và luôn ghi rõ khi chưa cá nhân hóa.'}</p>
          <div className="muse-hero-actions">
            <a href="#muse-selection" className="button muse-primary" data-muse-scroll onClick={event => {
              event.preventDefault();
              toSelection();
            }}>Khám phá tuyển chọn <Icon name="arrow" /></a>
            <button type="button" className="muse-preference-link" data-studio-action="quiz" onClick={quiz}><Icon name="settings" /> {prefs.style ? 'Làm mới gu của tôi' : 'Tìm gu của tôi'}</button>
          </div>
          <div className="muse-personal-signature">
            <span>{name ? name[0] : 'H'}</span>
            <p>{personalized ? 'Tuyển chọn từ lịch sử tương tác của bạn' : 'Mỗi lựa chọn là một chút hiểu bạn hơn'}<small>{user ? 'Bạn chọn gu. HỲ.MA tìm cảm hứng.' : 'Đăng nhập để lưu tủ đồ phong cách của bạn'}</small></p>
          </div>
        </div>
        <div className="muse-gallery muse-gallery-sheet" aria-label="Ảnh cảm hứng">
          <MuseContactSheet name={name || 'bạn'} onOpen={toSelection} />
        </div>
      </section>
      <div className="muse-style-pass">
        <span className="style-pass-title"><Icon name="user" /> Thẻ phong cách <i>của {name || 'bạn'}</i></span>
        <div><small>Gu bạn đã chọn</small><b>{prefs.style || 'Đang khám phá'}</b></div>
        <div><small>{max ? 'Giới hạn đang lọc' : 'Ngân sách tham khảo'}</small><b>{max ? money(+max) : prefs.budget ? money(prefs.budget) : 'Tự do lựa chọn'}</b></div>
        <div><small>Trong tuyển chọn này</small><b>{data ? data.items.length : '…'} <span>thiết kế</span></b></div>
        <button type="button" data-studio-action="quiz" aria-label="Chỉnh sửa sở thích phong cách" onClick={quiz}><Icon name="settings" /><span>Điều chỉnh</span></button>
      </div>
      <div className="muse-selection-heading">
        <div><span className="small-label">Bạn có thể sẽ yêu những điều này</span><h2>Một góc riêng, <em>đúng gu bạn</em></h2></div>
        <div className="foryou-actions">
          <button type="button" className="button outline small" onClick={reload} disabled={loading}><Icon name="return" /> Làm mới</button>
          <button type="button" className="muse-how-link" data-muse-about onClick={() => showModal(<MuseExplainer />, true, 'Cách HỲ.MA gợi ý phong cách')}><Icon name="sparkles" /> HỲ.MA chọn cho bạn thế nào?</button>
        </div>
      </div>

      {data ? (
        <div className={`rec-status ${personalized || session ? 'is-personal' : 'is-fallback'}`} role="status">
          <span className="rec-status-mark" aria-hidden="true"><Icon name={personalized ? 'sparkles' : session ? 'eye' : chosen ? 'settings' : 'heart'} /></span>
          <div>
            <b>{personalized ? 'Đã cá nhân hóa từ lịch sử của bạn' : session ? 'Theo những món bạn vừa xem' : chosen ? 'Dựa trên sở thích bạn chọn' : 'Chưa cá nhân hóa'}</b>
            <p>{personalized ? REC_SOURCES[source].hint
              : session ? `${REC_SOURCES.session.hint} Bạn chưa đăng nhập nên HỲ.MA không dùng lịch sử tài khoản.`
              : chosen ? `${REC_SOURCES.preferences.hint}${prefSummary ? ` Sở thích hiện tại: ${prefSummary}.` : ''}`
              : !user ? 'Bạn chưa đăng nhập, nên đây là những thiết kế được quan tâm nhiều, giống nhau với mọi người. Chọn sở thích để xếp lại danh sách, hoặc xem vài món để nhận gợi ý theo phiên.'
              : `Bạn chưa có đủ lượt xem, lưu hoặc mua để HỲ.MA hiểu gu. Đây là những thiết kế được quan tâm nhiều${prefs.style ? `, ưu tiên phong cách “${prefs.style}” bạn đã chọn` : ''}.`}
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
            <p>HỲ.MA đang chọn thiết kế cho bạn và sẽ ghi rõ danh sách này dựa trên gì: lịch sử của bạn, những món bạn vừa xem, sở thích bạn chọn hay mức độ được quan tâm.</p>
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
            <label><span>Loại</span><select value={gender} onChange={event => updateQuery({ gender: event.target.value })}><option value="">Tất cả</option>{GENDERS.map(v => <option key={v} value={v}>{genderLabel(v)}</option>)}</select></label>
            <label><span>Màu</span><select value={color} onChange={event => updateQuery({ color: event.target.value })}><option value="">Mọi màu</option>{COLOR_CHOICES.map(v => <option key={v}>{v}</option>)}</select></label>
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
        {data && data.items.length > 0 && (
          <div className="foryou-view" role="group" aria-label="Cách xếp danh sách">
            <button type="button" aria-pressed={byStyle} onClick={() => setByStyle(true)}>Theo phong cách</button>
            <button type="button" aria-pressed={!byStyle} onClick={() => setByStyle(false)}>Theo thứ hạng</button>
            <small>{byStyle ? `${groups.length} nhóm · trong mỗi nhóm vẫn theo thứ hạng gợi ý` : 'Đúng thứ tự mô hình gợi ý trả về'}</small>
          </div>
        )}
        {data && (data.items.length
          ? (byStyle
            ? groups.map(g => (
              <section key={g.style} className="foryou-group" aria-label={`Phong cách ${g.style}`}>
                <header className="foryou-group-head">
                  <h2>{g.style}</h2><span>{g.items.length} thiết kế</span>
                  {g.style !== 'Phong cách khác' && <A href={`/san-pham?style=${encodeURIComponent(g.style)}`} className="underlined">Xem phong cách này <Icon name="arrow" /></A>}
                </header>
                <ProductGrid items={g.items} positions={g.positions} reason={personalized || session || chosen} source={source} feedback={personalized || session || chosen} tracking={tracking} onQuick={openQuick} />
              </section>
            ))
            : <ProductGrid items={data.items} reason={personalized || session || chosen} source={source} feedback={personalized || session || chosen} tracking={tracking} onQuick={openQuick} />)
          : <EmptyState title={filtered ? 'Không có gợi ý khớp bộ lọc' : 'Chưa có gợi ý nào'} description={filtered ? 'Thử bỏ bớt màu, size hoặc mức giá.' : 'Xem vài thiết kế trong bộ sưu tập để bắt đầu.'}
              button={filtered ? '' : 'Khám phá bộ sưu tập'} icon="sparkles" />)}
        {data && !data.items.length && filtered && <button type="button" className="button outline" onClick={() => updateQuery({ gender: '', color: '', size: '', max_price: '' })}>Xóa bộ lọc</button>}
      </section>

      {ring3D && data && data.items.length >= 3 && (
        <section className="muse-hero foryou-showcase" aria-label="Trưng bày 3D các thiết kế đầu danh sách">
          <div className="foryou-showcase-copy"><span className="small-label">Trưng bày 3D · tùy chọn</span><h2>Ngắm {Math.min(9, data.items.length)} thiết kế đầu <em>trên vòng xoay</em></h2>
            <p>Cùng danh sách và cùng thứ tự với lưới ở trên. Vòng xoay chỉ được tải khi bạn mở; kéo để xoay, bấm vào một món để xem chi tiết.</p>
            <button type="button" className="button outline small" aria-expanded={showRing} onClick={() => setShowRing(v => !v)}>{showRing ? 'Đóng trưng bày 3D' : 'Mở trưng bày 3D'}</button></div>
          {showRing && <div className="muse-gallery has-ring"><RingStage products={data.items.slice(0, 9)} /></div>}
        </section>
      )}

      {user && <RecommendationHistory />}
      <div className="muse-closing">
        <div><h3>Gu của bạn luôn có thể thay đổi</h3><p>Thử một điều mới. Lưu một thiết kế bạn yêu. Chúng mình sẽ tiếp tục lắng nghe.</p></div>
        <button className="button outline round" data-studio-action="quiz" onClick={quiz}>Kể thêm về gu của tôi <Icon name="arrow" /></button>
      </div>
    </section>
  );
}
