import { Grid2X2, House, ShoppingBag, Sparkles, UserRound } from 'lucide-react';
import { useApp } from '../context';
import { A } from './common';

const TABS = [
  { href: '/', label: 'Trang chủ', Icon: House },
  { href: '/san-pham', label: 'Danh mục', Icon: Grid2X2 },
  { href: '/danh-rieng-cho-ban', label: 'Dành cho bạn', Icon: Sparkles },
  { href: '/gio-hang', label: 'Giỏ hàng', Icon: ShoppingBag },
  { href: '/tai-khoan', label: 'Tài khoản', Icon: UserRound },
];

export function AndroidTabs({ pathname, categoriesOpen, onToggleCategories }: {
  pathname: string;
  categoriesOpen: boolean;
  onToggleCategories: () => void;
}) {
  const { cart } = useApp();
  return <nav className="android-tabs" aria-label="Điều hướng mua sắm">
    {TABS.map(({ href, label, Icon }) => {
      const count = href === '/gio-hang' ? cart.count : 0;
      const current = pathname === href ? 'page' : undefined;
      const content = <>
        <span className="android-tab-icon"><Icon size={20} aria-hidden="true" />
          {count > 0 && <span className="android-tab-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
        </span>
        {label}
      </>;
      if (href === '/san-pham') {
        return <button key={href} type="button" id="android-category-tab" aria-current={current}
          aria-expanded={categoriesOpen} aria-controls="android-shop-menu" aria-haspopup="dialog" onClick={onToggleCategories}>{content}</button>;
      }
      return <A key={href} href={href} aria-current={current} aria-label={count ? `${label}, ${count} sản phẩm` : undefined}>
        {content}
      </A>;
    })}
  </nav>;
}
