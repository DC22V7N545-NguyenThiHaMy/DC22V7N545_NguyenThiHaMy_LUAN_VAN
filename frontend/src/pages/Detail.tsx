import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import { api, errorMessage } from '../api';
import { A, Breadcrumb, ErrorState, LoadError, PageLoading, ProductGrid, type RecSource } from '../components/common';
import { OutfitBuilder } from '../components/Outfit';
import { ProductDetailView, useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { formatDate } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { recentlyViewed, rememberView, visitorId, type Tracking } from '../track';
import type { Outfit, Product, Recommendations, Review, Similar } from '../types';

const SIMILAR_TRACKING: Tracking = { slot: 'similar', method: 'clip' };
const ALSO_TRACKING: Tracking = { slot: 'also', method: 'collaborative' };
const DETAIL_TRACKING: Tracking = { slot: 'detail', method: 'hybrid' };

interface RecTab { key: string; method: string; label: string; note: string; items: Product[]; source: RecSource; tracking: Tracking; feedback?: boolean }

/**
 * Up to three blocks, each named after what it really is: A — close in look (CLIP on image + description), B — what
 * people with the same interest also looked at (item-to-item CF), C — personal picks (Hybrid, only when the shopper
 * really has history). Shown as tabs so the page stays short; a block with nothing to show is left out.
 */
function RecommendationTabs({ product, similar }: { product: Product; similar: Similar }) {
  const { user } = useApp();
  const openQuick = useQuickView();
  const { data: also, error: alsoError, reload: reloadAlso } = useAsync(() => api<Similar>(`/recommendations/also/${product.id}?k=8`), [product.id]);
  const { data: mine, error: mineError, reload: reloadMine } = useAsync(() => (user ? api<Recommendations>(`/recommendations/hybrid?k=8&visitor=${visitorId()}`) : Promise.resolve(null)), [user?.id, product.id]);
  // A list that failed is named with a retry; it is never silently left out (it would look like "nothing to suggest").
  const failures = [alsoError && <LoadError key="also" what="“Người có sở thích tương tự cũng quan tâm”" error={alsoError} onRetry={reloadAlso} />,
    mineError && <LoadError key="mine" what="“Có thể bạn sẽ thích”" error={mineError} onRetry={reloadMine} />].filter(Boolean);
  const tabs: RecTab[] = [
    { key: 'clip', method: similar.status === 'clip' ? 'CLIP' : 'Danh mục', label: similar.status === 'clip' ? 'Tương tự về hình ảnh và mô tả' : 'Cùng danh mục', source: similar.status === 'clip' ? 'similar' : 'category', tracking: SIMILAR_TRACKING,
      note: `${similar.message} Danh sách này giống nhau với mọi người.`, items: similar.items },
    { key: 'cf', method: 'CF', label: 'Người có sở thích tương tự cũng quan tâm', source: 'also', tracking: ALSO_TRACKING, note: also?.message || '', items: also?.items ?? [] },
    { key: 'hybrid', method: 'Hybrid', label: 'Có thể bạn sẽ thích', source: 'hybrid', tracking: DETAIL_TRACKING, feedback: true,
      note: 'Từ những món bạn đã xem, lưu và mua, kết hợp với hình ảnh sản phẩm. Chỉ hiện khi bạn có đủ lịch sử.',
      items: mine?.status === 'personalized' ? mine.items.filter(p => p.id !== product.id).slice(0, 8) : [] },
  ].filter(tab => tab.items.length) as RecTab[];
  const [chosen, setChosen] = useState('');
  const current = tabs.find(tab => tab.key === chosen) || tabs[0];
  if (!current) return failures.length ? <section className="section rec-tabs">{failures}</section> : null;
  return (
    <section className="section rec-tabs" style={{ paddingBottom: 0 }} aria-labelledby="rec-tabs-title">
      <div className="section-heading"><div><span className="small-label">Gợi ý thêm · HỲ.MA AI</span><h2 id="rec-tabs-title">Có thể bạn <em>cũng yêu.</em></h2></div></div>
      <div className="rec-tablist" role="tablist" aria-label="Cách gợi ý">
        {tabs.map(tab => (
          <button key={tab.key} type="button" role="tab" id={`rec-tab-${tab.key}`} aria-controls="rec-tab-panel" aria-selected={tab.key === current.key}
            className={tab.key === current.key ? 'active' : undefined} onClick={() => setChosen(tab.key)}><b className="rec-method">{tab.method}</b>{tab.label}<span>{tab.items.length}</span></button>
        ))}
      </div>
      {failures}
      <div role="tabpanel" id="rec-tab-panel" aria-labelledby={`rec-tab-${current.key}`}>
        <p className="rec-tab-note">{current.note}</p>
        <ProductGrid key={current.key} items={current.items} source={current.source} reason={current.key === 'hybrid'} feedback={current.feedback} tracking={current.tracking} className="four-column" onQuick={openQuick} />
      </div>
    </section>
  );
}

/**
 * Recently viewed (owner's PDP table, 03/12/2026): up to eight designs seen before, newest first, without the one on
 * screen. Signed in, the account's history (/history, the list "Đã xem gần đây" of the account page): reading it records
 * nothing. A guest's list is this browser's own (track.ts); /products/{id} records a view only for a signed-in user, so
 * a guest's fetches add nothing to the behaviour data either. Not a recommendation: no tracking, no AI label. A design
 * that is gone or no longer sold is skipped; with nothing left the block is not shown.
 */
function RecentlyViewed({ currentId }: { currentId: number }) {
  const { user } = useApp();
  const openQuick = useQuickView();
  const { data } = useAsync(async () => {
    if (user) return (await api<Product[]>('/history')).filter(p => p.id !== currentId).slice(0, 8);
    const ids = recentlyViewed().filter(id => id !== currentId).slice(0, 8);
    const items = await Promise.all(ids.map(id => api<Product>(`/products/${id}`).catch(() => null)));
    return items.filter((p): p is Product => !!p);
  }, [currentId, user?.id]);
  if (!data?.length) return null;
  return (
    <section className="section recently-viewed" aria-labelledby="recently-viewed-title">
      <div className="section-heading"><div><span className="small-label">Trên trình duyệt này</span><h2 id="recently-viewed-title">Bạn đã <em>xem gần đây</em></h2></div></div>
      <ProductGrid items={data} className="four-column" onQuick={openQuick} />
    </section>
  );
}

/** Also opened from "Đánh giá của tôi" on the account page (plan 2026-12-03-account-small-apis). */
export function ReviewForm({ productId, onSaved }: { productId: number; onSaved: () => void }) {
  const { toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(form) as Record<string, string>;
    const photo = form.get('photo');
    setError('');
    setBusy(true);
    try {
      const saved = await api<{ status: string }>(`/products/${productId}/reviews`, { method: 'POST', body: { rating: +values.rating, comment: values.comment } });
      if (photo instanceof File && photo.size) {
        const upload = new FormData();
        upload.append('file', photo);
        await api(`/products/${productId}/reviews/photo`, { method: 'POST', body: upload });
      }
      // While the shop reviews before publishing, the review waits instead of appearing at once (plan 2026-12-05-admin-l1-stock-reviews).
      toast(saved.status === 'pending' ? 'Cảm ơn bạn. Đánh giá đang chờ cửa hàng duyệt và sẽ hiện sau khi được duyệt.' : 'Cảm ơn bạn đã chia sẻ cảm nhận.');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="review-form" className="review-form" data-id={productId} onSubmit={submit}>
      <div className="field">
        <label htmlFor="review-rating">Đánh giá của bạn</label>
        <select id="review-rating" name="rating" defaultValue="5">
          <option value="5">★★★★★ — Rất yêu thích</option><option value="4">★★★★☆ — Hài lòng</option><option value="3">★★★☆☆ — Khá ổn</option>
          <option value="2">★★☆☆☆ — Chưa hài lòng</option><option value="1">★☆☆☆☆ — Cần cải thiện</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="review-comment">Chia sẻ cảm nhận</label>
        <textarea name="comment" id="review-comment" required minLength={3} maxLength={2000} placeholder="Phom dáng, chất liệu hay cảm giác khi mặc…" />
      </div>
      <div className="field">
        <label htmlFor="review-photo">Ảnh thực tế (không bắt buộc)</label>
        <input type="file" id="review-photo" name="photo" accept="image/jpeg,image/png,image/webp" />
        <span className="form-hint">JPG, PNG hoặc WebP, tối đa 5 MB. Ảnh được nén lại và không giữ thông tin gốc.</span>
      </div>
      <button className="button outline small" type="submit" disabled={busy}>Gửi đánh giá <Icon name="arrow" /></button>
      <div className="form-error">{error}</div>
    </form>
  );
}

const REPORT_REASONS: [key: string, label: string][] = [['spam', 'Spam, quảng cáo'], ['xuc-pham', 'Ngôn từ xúc phạm'], ['sai-san-pham', 'Không đúng sản phẩm'], ['khac', 'Lý do khác']];

/** A shopper tells the shop a review breaks the rules (plan 2026-12-05-admin-l1-stock-reviews). The shop decides; a report
 *  never hides the review by itself. */
function ReportForm({ review, onDone }: { review: Review; onDone: () => void }) {
  const { toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setBusy(true); setError('');
    try {
      await api(`/reviews/${review.id}/report`, { method: 'POST', body: { reason: values.reason, note: values.note } });
      toast('Cảm ơn bạn. Cửa hàng sẽ xem lại đánh giá này.');
      onDone();
    } catch (err) { setError(errorMessage(err)); setBusy(false); }
  }
  return (
    <form className="review-report-form" onSubmit={submit}>
      <h2>Báo cáo đánh giá của {review.name}</h2>
      <p className="modal-note">Cửa hàng sẽ đọc lại và quyết định giữ hay ẩn đánh giá. Người viết không biết ai đã báo cáo.</p>
      <fieldset className="report-reasons">
        <legend>Lý do</legend>
        {REPORT_REASONS.map(([key, label], i) => <label key={key} className="radio-line"><input type="radio" name="reason" value={key} defaultChecked={i === 0} /> {label}</label>)}
      </fieldset>
      <div className="field">
        <label htmlFor="report-note">Ghi chú (không bắt buộc)</label>
        <textarea id="report-note" name="note" maxLength={300} rows={3} />
      </div>
      <button className="button primary" type="submit" disabled={busy}>Gửi báo cáo</button>
      <div className="form-error" role="alert">{error}</div>
    </form>
  );
}

export default function Detail() {
  const { id } = useParams();
  const productId = Number(id);
  const { user, showModal, closeModal } = useApp();
  const reportReview = (review: Review) => showModal(<ReportForm review={review} onDone={closeModal} />, true, 'Báo cáo đánh giá');
  const openQuick = useQuickView();
  const { data, error, reload } = useAsync(async () => {
    const [p, similar, reviews, outfit] = await Promise.all([
      api<Product>(`/products/${productId}`), api<Similar>(`/recommendations/similar/${productId}?k=8`), api<Review[]>(`/products/${productId}/reviews`),
      // The outfit is an extra; the page still opens if it fails.
      api<Outfit>(`/recommendations/outfit/${productId}`).catch(() => null),
    ]);
    return { p, similar, reviews, outfit };
  }, [productId]);
  usePageReady(!!data, '/san-pham/' + id);
  useEffect(() => { if (data) rememberView(data.p.id); }, [data]);
  // Only a loaded product page gets the room reserved for the mobile buy bar.
  useEffect(() => {
    if (!data) return;
    document.body.classList.add('detail-route');
    return () => document.body.classList.remove('detail-route');
  }, [!!data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang tải thiết kế…" />;
  const { p, similar, reviews, outfit } = data;

  return (
    <section className="container page-space">
      <Breadcrumb label={p.name} previous />
      {/* Siblings need different keys (25/11/2026: all three used p.id, so going from one product to another left the
          previous product's blocks on the page). Each key still changes with the product, so each block starts fresh. */}
      <ProductDetailView key={`detail-${p.id}`} p={p} />
      {outfit && <OutfitBuilder key={`outfit-${p.id}`} outfit={outfit} onQuick={openQuick} />}
      <div className="review-section">
        <h2>Những cảm nhận chân thành</h2>
        {reviews.length ? reviews.map((r, i) => (
          <div key={i} className="review-item" data-simulated={!!r.simulated}>
            {r.simulated && <span className="demo-review-tag">Đánh giá mẫu · Mô phỏng</span>}
            <b>{r.name}</b> <span className="review-stars">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
            <p>{r.comment}</p>
            {r.image && <a href={r.image} target="_blank" rel="noopener" className="review-photo"><img src={r.image} alt={`Ảnh thực tế từ ${r.name}`} loading="lazy" width={120} height={160} /></a>}
            <time>{formatDate(r.created_at)}</time>
            {user && !r.mine && <button type="button" className="review-report" data-report-review={r.id} onClick={() => reportReview(r)}>Báo cáo vi phạm</button>}
          </div>
        )) : <p className="form-hint">Chưa có đánh giá. Hãy là người đầu tiên kể câu chuyện của bạn với thiết kế này.</p>}
        {user ? <ReviewForm productId={productId} onSaved={reload} /> : <A href="/tai-khoan" className="underlined" style={{ marginTop: 16 }}>Đăng nhập để chia sẻ cảm nhận →</A>}
      </div>
      <RecommendationTabs key={`recs-${p.id}`} product={p} similar={similar} />
      <RecentlyViewed key={`recent-${p.id}`} currentId={p.id} />
    </section>
  );
}
