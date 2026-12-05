import { useParams } from 'react-router';
import { api } from '../api';
import { A, EmptyState, ErrorState, MonoTitle, PageLoading, ProductGrid } from '../components/common';
import { Img } from '../components/Img';
import { useQuickView } from '../components/ProductDetail';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { CollectionCard, CollectionDetail } from '../types';

/* The owner's collections (plan 2026-12-05-admin-l2-categories-collections): /bo-suu-tap lists the ones on show,
   /bo-suu-tap/:slug shows one, its designs in the order the owner set. */

function CollectionList() {
  const { data, error, reload } = useAsync(() => api<CollectionCard[]>('/collections'), []);
  usePageReady(!!data, '/bo-suu-tap', 'Bộ sưu tập');
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang tải bộ sưu tập…" />;
  return (
    <section className="container page-space collection-page">
      <div className="breadcrumb"><A href="/">Trang chủ</A><span>/</span><span>Bộ sưu tập</span></div>
      <div className="page-intro">
        <span className="small-label">Do HỲ.MA tuyển chọn</span>
        <h1 className="page-mono-title"><MonoTitle title="Bộ sưu tập" /></h1>
        <p>Những nhóm thiết kế được chọn và sắp theo một câu chuyện, mỗi bộ một trang riêng.</p>
      </div>
      {data.length ? (
        <div className="collection-grid">
          {data.map(c => (
            <A key={c.slug} href={`/bo-suu-tap/${c.slug}`} className="collection-card" data-collection={c.slug}>
              <span className="collection-card-photo"><Img src={c.cover_image} alt="" sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw" /></span>
              <span className="small-label">{c.count} thiết kế</span>
              <b>{c.name}</b>
              {c.description && <span className="collection-card-text">{c.description}</span>}
            </A>
          ))}
        </div>
      ) : (
        <EmptyState title="Chưa có bộ sưu tập nào" description="Các bộ sưu tập mới sẽ xuất hiện ở đây. Trong lúc chờ, bạn có thể xem toàn bộ thiết kế." />
      )}
    </section>
  );
}

function CollectionView({ slug }: { slug: string }) {
  const { data, error, reload } = useAsync(() => api<CollectionDetail>(`/collections/${encodeURIComponent(slug)}`), [slug]);
  const openQuick = useQuickView();
  usePageReady(!!data, `/bo-suu-tap/${slug}`, data?.name);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang tải bộ sưu tập…" />;
  return (
    <section className="container page-space collection-page">
      <div className="breadcrumb"><A href="/">Trang chủ</A><span>/</span><A href="/bo-suu-tap">Bộ sưu tập</A><span>/</span><span>{data.name}</span></div>
      <header className="collection-hero">
        <div className="collection-hero-photo"><Img src={data.cover_image} alt={data.name} sizes="(max-width: 900px) 100vw, 50vw" /></div>
        <div className="collection-hero-copy">
          <span className="small-label">Bộ sưu tập · {data.items.length} thiết kế</span>
          <h1 className="page-mono-title"><MonoTitle title={data.name} /></h1>
          {data.description && <p>{data.description}</p>}
          <A className="underlined" href="/bo-suu-tap">Xem các bộ sưu tập khác <Icon name="arrow" /></A>
        </div>
      </header>
      <ProductGrid items={data.items} className="four-column" onQuick={openQuick} />
    </section>
  );
}

export function CollectionsPage() {
  const { slug } = useParams();
  return slug ? <CollectionView key={slug} slug={slug} /> : <CollectionList />;
}
