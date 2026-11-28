import { useParams } from 'react-router';
import { EmptyState } from '../../components/common';
import { useApp } from '../../context';
import { usePageReady } from '../../hooks/usePageReady';
import { AuthPanel } from '../Auth';
import { MethodologySection } from './Methodology';
import { AdminHead, AdminShell } from './adminUi';
import { AiSection } from './AiModels';
import { InteractionsSection, UsersSection } from './Customers';
import { Dashboard } from './Dashboard';
import { DatasetSection } from './Dataset';
import { EvaluationSection } from './Evaluation';
import { OnlineSection } from './Online';
import { OrdersSection } from './Orders';
import { ProductsSection, TaxonomySection } from './Products';
import { SettingsSection } from './Settings';
import { VouchersSection } from './Vouchers';

/* The admin page: picks the section for the address and guards it for admins. */
function Missing() {
  usePageReady(true, '/quan-tri/?');
  return <AdminHead title="Không tìm thấy trang quản trị" description="Chọn một mục trong thanh điều hướng." />;
}

function Section({ section }: { section: string }) {
  switch (section) {
    case '': return <Dashboard />;
    case 'san-pham': return <ProductsSection />;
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
    default: return <Missing />;
  }
}

export default function AdminPage() {
  const { user } = useApp();
  const { section = '' } = useParams();
  if (!user) return <AuthPanel />;
  if (user.role !== 'admin') {
    return <section className="container page-space"><EmptyState title="Góc này dành cho quản trị viên" description="Bạn vẫn có cả một thế giới cảm hứng để khám phá." button="Về cửa hàng" href="/" icon="shield" /></section>;
  }
  return <AdminShell section={section}><Section key={section} section={section} /></AdminShell>;
}
