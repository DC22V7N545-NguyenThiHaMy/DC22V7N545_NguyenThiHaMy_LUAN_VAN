import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { api } from '../api/api';
import { Breadcrumb, ErrorState, LoadError, PageLoading, ProductGrid, type RecSource } from '../components/common';
import { OutfitBuilder } from '../components/Outfit';
import { ProductDetailView, useQuickView } from '../components/ProductDetail';
import { ProductReviews } from '../components/ProductReviews';
import { useApp } from '../context';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { recentlyViewed, rememberView, visitorId, type Tracking } from '../api/track';
import type { Outfit, Product, Recommendations, Similar } from '../types';

const SIMILAR_TRACKING: Tracking = { slot: 'similar', method: 'clip' };
const ALSO_TRACKING: Tracking = { slot: 'also', method: 'collaborative' };
const DETAIL_TRACKING: Tracking = { slot: 'detail', method: 'hybrid' };

interface RecTab { key: string; method: string; label: string; items: Product[]; source: RecSource; tracking: Tracking; feedback?: boolean }

/**
 * Up to three blocks, each named after what it really is: A — close in look (CLIP on image + description), B — what
 * people with the same interest also looked at (item-to-item CF), C — personal picks (Hybrid, only when the shopper
 * really has history). Shown as tabs so the page stays short; a block with nothing to show is left out.
 */
function RecommendationTabs({ product }: { product: Product }) {
  const { user } = useApp();
  const openQuick = useQuickView();
  const { data: similar, error: similarError, reload: reloadSimilar } = useAsync(() => api<Similar>(`/recommendations/similar/${product.id}?k=8`), [product.id]);
  const { data: also, error: alsoError, reload: reloadAlso } = useAsync(() => api<Similar>(`/recommendations/also/${product.id}?k=8`), [product.id]);
  const { data: mine, error: mineError, reload: reloadMine } = useAsync(() => (user ? api<Recommendations>(`/recommendations/hybrid?k=8&visitor=${visitorId()}`) : Promise.resolve(null)), [user?.id, product.id]);
  // A list that failed is named with a retry; it is never silently left out (it would look like "nothing to suggest").
  const failures = [similarError && <LoadError key="similar" what="“Sản phẩm tương tự”" error={similarError} onRetry={reloadSimilar} />,
    alsoError && <LoadError key="also" what="“Người có sở thích tương tự cũng quan tâm”" error={alsoError} onRetry={reloadAlso} />,
    mineError && <LoadError key="mine" what="“Có thể bạn sẽ thích”" error={mineError} onRetry={reloadMine} />].filter(Boolean);
  const tabs: RecTab[] = [
    { key: 'clip', method: similar?.status === 'clip' ? 'CLIP' : 'Danh mục', label: similar?.status === 'clip' ? 'Tương tự về hình ảnh và mô tả' : 'Cùng danh mục', source: similar?.status === 'clip' ? 'similar' : 'category', tracking: SIMILAR_TRACKING,
      items: similarError ? [] : similar?.items ?? [] },
    { key: 'cf', method: 'CF', label: 'Người có sở thích tương tự cũng quan tâm', source: 'also', tracking: ALSO_TRACKING, items: also?.items ?? [] },
    { key: 'hybrid', method: 'Hybrid', label: 'Có thể bạn sẽ thích', source: 'hybrid', tracking: DETAIL_TRACKING, feedback: true,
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

export default function Detail() {
  const { id } = useParams();
  const productId = Number(id);
  const openQuick = useQuickView();
  const { data, error, reload } = useAsync(async () => {
    const [p, outfit] = await Promise.all([
      api<Product>(`/products/${productId}`),
      // The outfit is an extra; the page still opens if it fails.
      api<Outfit>(`/recommendations/outfit/${productId}`).catch(() => null),
    ]);
    return { p, outfit };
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
  const { p, outfit } = data;

  return (
    <section className="container page-space">
      <Breadcrumb label={p.name} previous />
      {/* Siblings need different keys (25/11/2026: all three used p.id, so going from one product to another left the
          previous product's blocks on the page). Each key still changes with the product, so each block starts fresh. */}
      <ProductDetailView key={`detail-${p.id}`} p={p} />
      {outfit && <OutfitBuilder key={`outfit-${p.id}`} outfit={outfit} onQuick={openQuick} />}
      <ProductReviews key={`reviews-${p.id}`} productId={p.id} onSaved={reload} />
      <RecommendationTabs key={`recs-${p.id}`} product={p} />
      <RecentlyViewed key={`recent-${p.id}`} currentId={p.id} />
    </section>
  );
}
