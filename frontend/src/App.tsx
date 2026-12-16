import { lazy, Suspense, useEffect } from 'react';
import type React from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { resetImpressions } from './api/track';
import { Layout } from './components/Layout';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import { PageLoading } from './components/common';

// Only the home page is in the first bundle; every other page is its own chunk, fetched when it is opened (and the
// likely next ones are fetched in the background once the first page is idle, see warmPages). The admin is a third of
// the code and only administrators open it.
const named = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => lazy(() => load().then(m => ({ default: m[name] })));
const loadAccount = () => import('./pages/Account');
const loadCart = () => import('./pages/Cart');
const loadJournal = () => import('./pages/Journal');
const loadCatalog = () => import('./pages/Catalog');
const loadDetail = () => import('./pages/Detail');
const Catalog = lazy(loadCatalog);
const Detail = lazy(loadDetail);
const ForYou = lazy(() => import('./pages/ForYou'));
const ImageSearch = lazy(() => import('./pages/ImageSearch'));
const ComparePage = lazy(() => import('./pages/Compare'));
const LooksPage = lazy(() => import('./pages/Looks'));
const AccountPage = named(loadAccount, 'AccountPage');
const FavoritesPage = named(loadAccount, 'FavoritesPage');
const OrdersPage = named(loadAccount, 'OrdersPage');
const NotificationsPage = named(loadAccount, 'NotificationsPage');
const ReturnsPage = named(() => import('./pages/ReturnsPoints'), 'ReturnsPage');
const PointsPage = named(() => import('./pages/ReturnsPoints'), 'PointsPage');
const CartPage = named(loadCart, 'CartPage');
const CheckoutPage = named(loadCart, 'CheckoutPage');
const JournalPage = named(loadJournal, 'JournalPage');
const InfoPageView = named(loadJournal, 'InfoPageView');
const AboutPage = named(() => import('./pages/About'), 'AboutPage');
const ContactPage = named(() => import('./pages/Contact'), 'ContactPage');
const CollectionsPage = named(() => import('./pages/Collections'), 'CollectionsPage');
const AdminPage = lazy(() => import('./pages/admin/Admin'));
const admin = <Suspense fallback={<PageLoading label="Đang mở trang quản trị…" />}><AdminPage /></Suspense>;

/** The catalogue, a product page and the bag are where most visits go next: fetch them when the browser is idle. */
function warmPages() {
  const run = () => { loadCatalog(); loadDetail(); loadCart(); };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 }); else setTimeout(run, 2500);
}

export default function App() {
  const { pathname, search } = useLocation();
  // A new page view counts its recommendation impressions afresh.
  useEffect(() => resetImpressions(), [pathname, search]);
  useEffect(() => { warmPages(); }, []);
  return (
    <Layout>
      <Suspense fallback={<PageLoading label="Đang mở trang…" />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/san-pham" element={<Catalog />} />
        <Route path="/san-pham/:id" element={<Detail />} />
        <Route path="/danh-rieng-cho-ban" element={<ForYou />} />
        <Route path="/tai-khoan" element={<AccountPage />} />
        <Route path="/yeu-thich" element={<FavoritesPage />} />
        <Route path="/gio-hang" element={<CartPage />} />
        <Route path="/thanh-toan" element={<CheckoutPage />} />
        <Route path="/don-hang" element={<OrdersPage />} />
        <Route path="/doi-tra" element={<ReturnsPage />} />
        <Route path="/diem-thuong" element={<PointsPage />} />
        <Route path="/thong-bao" element={<NotificationsPage />} />
        <Route path="/so-sanh" element={<ComparePage />} />
        <Route path="/phoi-do" element={<LooksPage />} />
        <Route path="/tim-bang-anh" element={<ImageSearch />} />
        <Route path="/cam-hung" element={<JournalPage />} />
        <Route path="/cam-hung/:slug" element={<JournalPage />} />
        <Route path="/bo-suu-tap" element={<CollectionsPage />} />
        <Route path="/bo-suu-tap/:slug" element={<CollectionsPage />} />
        <Route path="/thong-tin/:slug" element={<InfoPageView />} />
        <Route path="/gioi-thieu" element={<AboutPage />} />
        <Route path="/lien-he" element={<ContactPage />} />
        <Route path="/quan-tri" element={admin} />
        <Route path="/quan-tri/:section" element={admin} />
        {/* Add / edit a design on its own page (owner, 02/12/2026). */}
        <Route path="/quan-tri/san-pham/moi" element={admin} />
        <Route path="/quan-tri/san-pham/:id/sua" element={admin} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    </Layout>
  );
}
