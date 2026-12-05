import { useLocation, useParams } from 'react-router';
import { A, EmptyState } from '../../components/common';
import { useApp } from '../../context';
import { usePageReady } from '../../hooks/usePageReady';
import { Icon } from '../../icons';
import { AuthPanel } from '../Auth';
import { MethodologySection } from './Methodology';
import { AdminHead, AdminShell, canOpen, openGroups, sectionTitle } from './adminUi';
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
import { CollectionsSection } from './Collections';
import { ArticlesSection, PagesSection, SiteContentSection } from './Content';
import { SuppliersSection } from './Suppliers';
import { CampaignsSection, SaleProgramsSection } from './Marketing';
import { RolesSection } from './Roles';
import { ReturnsSection } from './Returns';
import { MembersSection } from './Members';
import { ReconciliationSection } from './Reconciliation';
import { StatisticsSection } from './Statistics';
import { VouchersSection } from './Vouchers';

/* The admin page: picks the section for the address and guards it for admins. */
function Missing() {
  usePageReady(true, '/quan-tri/?');
  return <AdminHead title="Không tìm thấy trang quản trị" description="Chọn một mục trong thanh điều hướng" />;
}

/* A page the user's staff role does not include (plan 2026-12-05-admin-l5-roles). The server refuses it anyway (403); this
   says so plainly and links the pages the role does open. */
function NoAccess({ section }: { section: string }) {
  const { user } = useApp();
  usePageReady(true, '/quan-tri/' + section);
  const groups = openGroups(user);
  return (
    <>
      <AdminHead title="Không có quyền xem trang này" description={groups.length ? `Vai trò ${user?.staff_role ? `“${user.staff_role}” ` : ''}không gồm trang này. Bạn có thể mở:` : 'Tài khoản của bạn chưa được gán vai trò nào. Nhờ quản trị viên gán vai trò ở trang Người dùng.'} />
      {groups.length > 0 && <ul className="no-access-links" data-no-access>{groups.map(g => <li key={g.key}><A className="button outline small" href={g.href}>{g.label} <Icon name="arrow" /></A></li>)}</ul>}
    </>
  );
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
    case 'xuat-kho': return <IssuesSection />;
    case 'kiem-ke': return <StocktakesSection />;
    case 'bo-suu-tap': return <CollectionsSection />;
    case 'noi-dung': return <SiteContentSection />;
    case 'bai-viet': return <ArticlesSection />;
    case 'trang-tinh': return <PagesSection />;
    case 'nha-cung-cap': return <SuppliersSection />;
    case 'flash-sale': case 'chuong-trinh-giam-gia': return <SaleProgramsSection key={section} section={section} />;
    case 'email-marketing': case 'chien-dich': return <CampaignsSection key={section} section={section} />;
    case 'vai-tro': return <RolesSection />;
    case 'doi-tra': return <ReturnsSection />;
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
  if (user.role !== 'admin' && user.role !== 'staff') {
    return <section className="container page-space"><EmptyState title="Góc này dành cho quản trị viên" description="Bạn vẫn có cả một thế giới cảm hứng để khám phá." button="Về cửa hàng" href="/" icon="shield" /></section>;
  }
  if (editor !== null) return <AdminShell section="san-pham">{canOpen(user, 'san-pham') ? <ProductEditorPage key={pathname} id={editor === 'new' ? null : editor} /> : <NoAccess section="san-pham" />}</AdminShell>;
  // A page unknown here stays "not found"; a known page outside the staff role says so.
  const known = sectionTitle(section) !== undefined;
  return <AdminShell section={section}>{known && !canOpen(user, section) ? <NoAccess key={section} section={section} /> : <Section key={section} section={section} />}</AdminShell>;
}
