import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import { api, errorMessage } from '../api';
import { A, Breadcrumb, EmptyState, ErrorState, ProductGrid } from '../components/common';
import { OutfitBuilder } from '../components/Outfit';
import { ProductDetailView, useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { formatDate } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import { rememberView, type Tracking } from '../track';
import type { Outfit, Product, Review, Similar } from '../types';

const SIMILAR_TRACKING: Tracking = { slot: 'similar', method: 'clip' };

function ReviewForm({ productId, onSaved }: { productId: number; onSaved: () => void }) {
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
      await api(`/products/${productId}/reviews`, { method: 'POST', body: { rating: +values.rating, comment: values.comment } });
      if (photo instanceof File && photo.size) {
        const upload = new FormData();
        upload.append('file', photo);
        await api(`/products/${productId}/reviews/photo`, { method: 'POST', body: upload });
      }
      toast('Cảm ơn bạn đã chia sẻ cảm nhận.');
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

export default function Detail() {
  const { id } = useParams();
  const productId = Number(id);
  const { user } = useApp();
  const openQuick = useQuickView();
  const { data, error, reload } = useAsync(async () => {
    const [p, similar, reviews, outfit] = await Promise.all([
      api<Product>(`/products/${productId}`), api<Similar>(`/recommendations/similar/${productId}`), api<Review[]>(`/products/${productId}/reviews`),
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

  if (error) return <ErrorState error={error} />;
  if (!data) return null;
  const { p, similar, reviews, outfit } = data;

  return (
    <section className="container page-space">
      <Breadcrumb label={p.name} previous />
      <ProductDetailView key={p.id} p={p} />
      {outfit && <OutfitBuilder key={p.id} outfit={outfit} onQuick={openQuick} />}
      <div className="review-section">
        <h2>Những cảm nhận chân thành</h2>
        {reviews.length ? reviews.map((r, i) => (
          <div key={i} className="review-item" data-simulated={!!r.simulated}>
            {r.simulated && <span className="demo-review-tag">Đánh giá mẫu · Mô phỏng</span>}
            <b>{r.name}</b> <span className="review-stars">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
            <p>{r.comment}</p>
            {r.image && <a href={r.image} target="_blank" rel="noopener" className="review-photo"><img src={r.image} alt={`Ảnh thực tế từ ${r.name}`} loading="lazy" width={120} height={160} /></a>}
            <time>{formatDate(r.created_at)}</time>
          </div>
        )) : <p className="form-hint">Chưa có đánh giá. Hãy là người đầu tiên kể câu chuyện của bạn với thiết kế này.</p>}
        {user ? <ReviewForm productId={productId} onSaved={reload} /> : <A href="/tai-khoan" className="underlined" style={{ marginTop: 16 }}>Đăng nhập để chia sẻ cảm nhận →</A>}
      </div>
      <div className="section" style={{ paddingBottom: 0 }}>
        <div className="section-heading"><div><span className="small-label">{similar.status === 'clip' ? 'TƯƠNG TỰ VỀ HÌNH ẢNH · CLIP' : 'CÙNG DANH MỤC'}</span><h2>Có thể bạn <em>cũng yêu.</em></h2><p>{similar.message} Danh sách này giống nhau với mọi người, không dựa vào lịch sử của bạn.</p></div></div>
        {similar.items.length ? <ProductGrid items={similar.items} source={similar.status === 'clip' ? 'similar' : 'category'} tracking={SIMILAR_TRACKING} onQuick={openQuick} /> : <EmptyState title="Một thiết kế thật riêng" description="Những lựa chọn cùng phong cách sẽ sớm xuất hiện." />}
      </div>
    </section>
  );
}
