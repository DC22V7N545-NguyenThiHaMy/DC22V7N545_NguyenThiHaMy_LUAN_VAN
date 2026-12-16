import { Navigate, useLocation, useParams } from 'react-router';
import { EmptyState } from '../../components/common';
import { useApp } from '../../context';
import { usePageReady } from '../../hooks/usePageReady';
import { AuthPanel } from '../Auth';
import { MethodologySection } from './Methodology';
import { AdminHead, AdminShell } from '../../components/admin/adminUi';
import { AiSection } from './AiModels';
import { InteractionsSection, UsersSection } from './Customers';
import { Dashboard } from './Dashboard';
import { DatasetSection } from './Dataset';
import { EvaluationSection } from './Evaluation';
import { OnlineSection } from './Online';
import { OrdersSection } from './Orders';
import { ProductEditorPage, ProductsSection, TaxonomySection } from './Products';
import { ActivityLogSection, TransactionsSection, VariantsSection } from './Reports';
import { MediaSection, NoticesSection, ReviewsSection, SegmentsSection, StockMovementsSection } from './Operations';
import { SettingsSection } from './Settings';
import { IssuesSection, StocktakesSection } from './StockOps';
import { InventorySection } from './Inventory';
import { CollectionsSection } from './Collections';
import { ArticlesSection, PagesSection, SiteContentSection } from './Content';
import { SuppliersSection } from './Suppliers';
import { CampaignsSection, SaleProgramsSection } from './Marketing';
import { ReturnsSection } from './Returns';
import { MembersSection } from './Members';
import { ReconciliationSection } from './Reconciliation';
import { StatisticsSection } from './Statistics';
import { VouchersSection } from './Vouchers';
import { WarrantiesSection } from './Warranties';

/* The admin page: picks the section for the address and guards it for admins. */
function Missing() {
  usePageReady(true, '/quan-tri/?');
  return <AdminHead title="Không tìm thấy trang quản trị" />;
}

function Section({ section }: { section: string }) {
  switch (section) {
    case '': return <Dashboard />;
    case 'san-pham': return <ProductsSection />;
    case 'thong-ke': return <StatisticsSection />;
    case 'danh-muc': case 'thuong-hieu': return <TaxonomySection section={section} />;
    case 'nguoi-dung': return <UsersSection />;
    case 'don-hang': return <OrdersSection />;
    case 'ma-giam-gia': return <VouchersSection />;
    case 'tuong-tac': return <InteractionsSection />;
    case 'ai': return <AiSection />;
    case 'cai-dat': return <SettingsSection />;
    case 'danh-gia': return <EvaluationSection />;
    case 'phuong-phap': return <MethodologySection />;
    case 'online': return <OnlineSection />;
    case 'dataset': return <DatasetSection />;
    case 'giao-dich': return <TransactionsSection />;
    case 'doi-soat': return <ReconciliationSection />;
    case 'bien-the': return <VariantsSection />;
    case 'nhat-ky': return <ActivityLogSection />;
    case 'bien-dong-kho': return <StockMovementsSection />;
    case 'danh-gia-khach': return <ReviewsSection />;
    case 'nhom-khach': return <SegmentsSection />;
    case 'thong-bao': return <NoticesSection />;
    case 'media': return <MediaSection />;
    case 'kho-hang': return <InventorySection />;
    case 'xuat-kho': return <IssuesSection />;
    case 'kiem-ke': return <StocktakesSection />;
    case 'bo-suu-tap': return <CollectionsSection />;
    case 'noi-dung': return <SiteContentSection />;
    case 'bai-viet': return <ArticlesSection />;
    case 'trang-tinh': return <PagesSection />;
    case 'nha-cung-cap': return <SuppliersSection />;
    case 'flash-sale': case 'chuong-trinh-giam-gia': return <SaleProgramsSection key={section} section={section} />;
    case 'email-marketing': case 'chien-dich': return <CampaignsSection key={section} section={section} />;
    case 'doi-tra': return <ReturnsSection />;
    case 'bao-hanh': return <WarrantiesSection />;
    case 'thanh-vien': return <MembersSection />;
    default: return <Missing />;
  }
}

export default function AdminPage() {
  const { user } = useApp();
  const { section = '', id } = useParams();
  const { pathname } = useLocation();
  // /quan-tri/san-pham/moi and /quan-tri/san-pham/{id}/sua: the design editor, with "Sản phẩm" lit in the sidebar.
  const editor = pathname.replace(/\/$/, '') === '/quan-tri/san-pham/moi' ? 'new' : /^\/quan-tri\/san-pham\/\d+\/sua\/?$/.test(pathname) ? Number(id) : null;
  if (!user) return <AuthPanel />;
  if (user.role !== 'admin') {
    return <section className="container page-space"><EmptyState title="Góc này dành cho quản trị viên" description="Bạn vẫn có cả một thế giới cảm hứng để khám phá." button="Về cửa hàng" href="/" icon="shield" /></section>;
  }
  if (section === 'vai-tro') return <Navigate to="/quan-tri/nguoi-dung?loc=quan-tri" replace />;
  if (editor !== null) return <AdminShell section="san-pham"><ProductEditorPage key={pathname} id={editor === 'new' ? null : editor} /></AdminShell>;
  return <AdminShell section={section}><Section key={section} section={section} /></AdminShell>;
}
