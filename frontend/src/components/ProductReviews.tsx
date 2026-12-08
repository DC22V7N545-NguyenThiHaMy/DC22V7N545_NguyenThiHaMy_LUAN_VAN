import { useId, useRef, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { A, LoadError, SectionLoading } from './common';
import { useApp } from '../context';
import { formatDate, num, percent } from '../format';
import { useAsync } from '../hooks/useAsync';
import { Icon } from '../icons';
import type { MyReviews, OwnProductReview, ProductReviews as ReviewData, Review } from '../types';

const STARS = [5, 4, 3, 2, 1];
const RATINGS = ['Cần cải thiện', 'Chưa hài lòng', 'Khá ổn', 'Hài lòng', 'Rất yêu thích'];
const PAGE_SIZE = 6;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function ReviewStars({ rating }: { rating: number }) {
  return (
    <span className="product-review-stars" role="img" aria-label={`${num(rating)} trên 5 sao`}>
      {'★'.repeat(Math.round(rating))}<span className="product-review-stars-off">{'☆'.repeat(5 - Math.round(rating))}</span>
    </span>
  );
}

/** Used on the product and in the account's review dialog. */
export function ReviewForm({ productId, onSaved, initial }: {
  productId: number; onSaved: () => void; initial?: OwnProductReview | null;
}) {
  const { toast } = useApp();
  const formId = useId();
  const running = useRef(false);
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedStatus, setSavedStatus] = useState('');

  function complete(status: string) {
    toast(status === 'pending'
      ? 'Đánh giá của bạn đang chờ cửa hàng duyệt.'
      : 'Đã lưu đánh giá của bạn.');
    onSaved();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current) return;
    const form = new FormData(event.currentTarget);
    const comment = String(form.get('comment') ?? '').trim();
    const picked = form.get('photo');
    const photo = picked instanceof File && picked.size ? picked : null;
    if (!savedStatus && (!rating || comment.length < 3)) {
      setError('Chọn số sao và nhập nhận xét có ít nhất 3 ký tự.');
      return;
    }
    if (photo && photo.type && !PHOTO_TYPES.includes(photo.type)) {
      setError('Chọn ảnh JPG, PNG hoặc WebP.');
      return;
    }
    running.current = true;
    setBusy(true);
    setError('');
    let status = savedStatus;
    try {
      if (!status) {
        const saved = await api<{ status: string }>(`/products/${productId}/reviews`, { method: 'POST', body: { rating, comment } });
        status = saved.status;
      }
      if (photo) {
        const upload = new FormData();
        upload.append('file', photo);
        await api(`/products/${productId}/reviews/photo`, { method: 'POST', body: upload });
      }
      complete(status);
    } catch (err) {
      if (status) setSavedStatus(status);
      setError(status ? `Đã lưu nhận xét. Ảnh chưa được tải lên. ${errorMessage(err)}` : errorMessage(err));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <form id="review-form" className="review-form product-review-form" data-id={productId} onSubmit={submit} aria-busy={busy}>
      <fieldset className="product-review-picker" disabled={busy || !!savedStatus}>
        <legend>Đánh giá của bạn</legend>
        <div className="product-review-options">
          {[...STARS].reverse().map(stars => (
            <label key={stars}>
              <input className="visually-hidden" type="radio" name="rating" value={stars} checked={rating === stars}
                aria-label={`${stars} sao`} onChange={() => setRating(stars)} required />
              <span aria-hidden="true">{stars <= rating ? '★' : '☆'}</span>
            </label>
          ))}
          <span className="product-review-rating-hint" aria-live="polite">{RATINGS[rating - 1] ?? 'Chọn số sao'}</span>
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${formId}-comment`}>Nhận xét</label>
        <textarea id={`${formId}-comment`} name="comment" required minLength={3} maxLength={2000} defaultValue={initial?.comment}
          readOnly={!!savedStatus} disabled={busy} placeholder="Bạn thấy phom dáng, chất liệu và kích cỡ thế nào?" />
      </div>
      <div className="field">
        <label htmlFor={`${formId}-photo`}>Ảnh thực tế <span className="product-review-muted">(không bắt buộc)</span></label>
        <input type="file" id={`${formId}-photo`} name="photo" accept={PHOTO_TYPES.join(',')} disabled={busy} aria-describedby={`${formId}-hint`} />
        <p id={`${formId}-hint`} className="product-review-muted">
          {initial?.image ? 'Chọn ảnh mới để thay ảnh hiện tại. ' : ''}JPG, PNG hoặc WebP
        </p>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="product-review-form-actions">
        <button className="button primary" type="submit" disabled={busy}>
          {busy ? 'Đang lưu…' : savedStatus ? 'Thử tải ảnh lại' : initial ? 'Lưu đánh giá' : 'Gửi đánh giá'} <Icon name="arrow" />
        </button>
        {savedStatus && <button type="button" className="button outline" disabled={busy} onClick={() => complete(savedStatus)}>Hoàn tất</button>}
      </div>
    </form>
  );
}

const REPORT_REASONS: [key: string, label: string][] = [['spam', 'Spam, quảng cáo'], ['xuc-pham', 'Ngôn từ xúc phạm'], ['sai-san-pham', 'Không đúng sản phẩm'], ['khac', 'Lý do khác']];

function ReportForm({ review, onDone }: { review: Review; onDone: () => void }) {
  const { toast } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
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

type Filter = 'all' | 'photo' | number;

function fromReviewList(items: Review[], filter: Filter, page: number): ReviewData {
  const counts = STARS.map(() => 0);
  for (const item of items) counts[item.rating - 1]++;
  const total = items.length;
  const photos = items.filter(item => item.image).length;
  const average = total ? Math.round(items.reduce((sum, item) => sum + item.rating, 0) / total * 10) / 10 : null;
  const own = items.find(item => item.mine && !item.simulated);
  const filtered = items.filter(item => filter === 'all' || (filter === 'photo' ? !!item.image : item.rating === filter));
  return {
    items: filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    summary: { total, average, counts, photos, simulated: items.filter(item => item.simulated).length },
    own: own ? { rating: own.rating, comment: own.comment, image: own.image ?? null, status: 'published' } : null,
  };
}

export function ProductReviews({ productId, onSaved }: { productId: number; onSaved: () => void }) {
  const { user, showModal, closeModal } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const { data: eligibility, error: eligibilityError, reload: reloadEligibility } = useAsync(async () => {
    if (!user) return null;
    const { pending, written } = await api<MyReviews>('/my/reviews');
    return { productId, viewerId: user.id, allowed: [...pending, ...written].some(item => item.product_id === productId) };
  }, [productId, user?.id]);
  const { data, error, loading, reload } = useAsync(async () => {
    const params = new URLSearchParams({ summary: 'true', limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
    if (filter === 'photo') params.set('has_photo', 'true');
    if (typeof filter === 'number') params.set('rating', String(filter));
    const result = await api<ReviewData | Review[]>(`/products/${productId}/reviews?${params}`);
    const reviews = Array.isArray(result) ? fromReviewList(result, filter, page) : result;
    return { ...reviews, filter, page, viewerId: user?.id };
  }, [productId, user?.id, filter, page]);
  const initial = data?.viewerId === user?.id ? data?.own : null;
  const hasEligibility = !!eligibility && eligibility.viewerId === user?.id && eligibility.productId === productId;
  const title = initial ? 'Sửa đánh giá' : 'Viết đánh giá';
  const queryChanged = data?.filter !== filter || data?.page !== page || data?.viewerId !== user?.id;
  const select = (value: Filter) => { setFilter(value); setPage(0); };
  const write = () => showModal(
    <div className="product-review-dialog"><h2>{title}</h2>
      <ReviewForm productId={productId} initial={initial} onSaved={() => { closeModal(); select('all'); reload(); reloadEligibility(); onSaved(); }} />
    </div>, true, title);
  const summary = data?.summary;
  const filteredTotal = summary ? (filter === 'all' ? summary.total : filter === 'photo' ? summary.photos : summary.counts[filter - 1]) : 0;
  const filters: { key: Filter; label: string; count: number }[] = summary ? [
    { key: 'all', label: 'Tất cả', count: summary.total },
    ...STARS.map(key => ({ key, label: `${key} sao`, count: summary.counts[key - 1] })),
    { key: 'photo', label: 'Có ảnh', count: summary.photos },
  ] : [];
  return (
    <section className="review-section product-reviews" id="danh-gia-san-pham" aria-labelledby="product-reviews-title">
      <header className="product-reviews-header">
        <h2 id="product-reviews-title">Đánh giá &amp; nhận xét sản phẩm</h2>
        {!user ? <A href="/tai-khoan" className="button outline product-review-cta"><Icon name="edit" />Đăng nhập để đánh giá</A> : eligibilityError ? (
          <button type="button" className="button outline product-review-cta" onClick={reloadEligibility}>Thử lại kiểm tra đơn hàng</button>
        ) : hasEligibility && eligibility.allowed ? (
          <button type="button" className="button primary product-review-cta" onClick={write} disabled={!data || data.viewerId !== user.id}>
            <Icon name="edit" />{title}
          </button>
        ) : null}
      </header>
      {user && hasEligibility && !eligibility.allowed && <p className="product-review-muted">Bạn có thể đánh giá sản phẩm này sau khi đơn hàng được giao.</p>}
      {initial?.status === 'pending' && <p className="product-review-status" role="status">Đánh giá của bạn đang chờ duyệt.</p>}
      {initial?.status === 'rejected' && <p className="product-review-status" role="status">Đánh giá của bạn chưa được đăng. Bạn có thể sửa và gửi lại.</p>}
      {summary && (
        <>
          <div className="product-review-overview">
            <div className="product-review-score">
              {summary.average !== null ? (
                <><p><strong>{summary.average.toLocaleString('vi-VN', { minimumFractionDigits: 1 })}</strong> <span>/ 5</span></p>
                  <ReviewStars rating={summary.average} /></>
              ) : <ReviewStars rating={0} />}
              <p className="product-review-muted">{summary.total ? `${num(summary.total)} đánh giá` : 'Chưa có đánh giá'}</p>
              {summary.simulated > 0 && <p className="product-review-muted">{num(summary.simulated)} đánh giá mô phỏng</p>}
            </div>
            <ul className="product-review-distribution" aria-label="Phân bố điểm đánh giá">
              {STARS.map(stars => {
                const count = summary.counts[stars - 1];
                const share = summary.total ? count / summary.total : 0;
                return <li key={stars}>
                  <span>{stars} sao</span>
                  <span className="product-review-track" aria-hidden="true"><span style={{ width: `${share * 100}%` }} /></span>
                  <span className="product-review-share">{percent(share, Number.isInteger(share * 100) ? 0 : 1)} ({num(count)})</span>
                </li>;
              })}
            </ul>
          </div>
          <div className="product-review-filters" role="group" aria-label="Lọc đánh giá">
            {filters.map(item => (
              <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => select(item.key)}>
                {item.key === 'photo' && <Icon name="camera" />}{item.label} <small>{num(item.count)}</small>
              </button>
            ))}
          </div>
        </>
      )}
      <div aria-busy={loading} aria-live="polite">
        {error ? <LoadError what="đánh giá sản phẩm" error={error} onRetry={reload} />
          : loading || queryChanged || !data ? <SectionLoading label="Đang tải đánh giá…" />
          : data.items.length ? (
            <ul className="product-review-list">
              {data.items.map(review => (
                <li key={review.id} className="product-review-entry" data-simulated={!!review.simulated}>
                  <span className="product-review-avatar" aria-hidden="true">{review.name.trim().charAt(0).toLocaleUpperCase('vi')}</span>
                  <div className="product-review-content">
                    <div className="product-review-meta">
                      <b>{review.name}</b>
                      {review.verified_purchase && <span className="product-review-verified"><Icon name="check" />Đã mua hàng</span>}
                      {review.simulated && <span className="product-review-sample">Mô phỏng</span>}
                      <time dateTime={review.created_at + 'Z'}>{formatDate(review.created_at)}</time>
                    </div>
                    <ReviewStars rating={review.rating} />
                    <p className="product-review-comment">{review.comment}</p>
                    {review.image && <a href={review.image} target="_blank" rel="noopener" className="product-review-photo">
                      <img src={review.image} alt={`Ảnh thực tế từ ${review.name}`} loading="lazy" width={96} height={112} />
                    </a>}
                    {user && !review.mine && <button type="button" className="product-review-report" data-report-review={review.id}
                      onClick={() => showModal(<ReportForm review={review} onDone={closeModal} />, true, 'Báo cáo đánh giá')}>Báo cáo vi phạm</button>}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="product-review-empty">{filter === 'all' ? 'Sản phẩm này chưa có nhận xét.' : 'Chưa có đánh giá phù hợp với bộ lọc.'}</p>}
      </div>
      {(page > 0 || filteredTotal > PAGE_SIZE) && (
        <nav className="product-review-pages" aria-label="Phân trang đánh giá">
          <button type="button" className="button outline small" disabled={loading || page === 0} onClick={() => setPage(page - 1)}>Trang trước</button>
          <span>{page + 1} / {Math.max(1, Math.ceil(filteredTotal / PAGE_SIZE))}</span>
          <button type="button" className="button outline small" disabled={loading || (page + 1) * PAGE_SIZE >= filteredTotal} onClick={() => setPage(page + 1)}>Trang sau</button>
        </nav>
      )}
    </section>
  );
}
