import {
  Archive, ArrowLeftRight, ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, Bell, BookText, Box, Camera, ChartColumn, Check, ChevronDown, CircleAlert, Clock, Database, Download, Eye, EyeOff, Flame, FunnelX, Hand, Headset, Heart, Layers, LayoutGrid, LogOut, Mail, MapPin, Maximize2, Menu, MessageSquareText, Minimize2, Minus, Moon, Package, PackagePlus, Pause, Pencil, Play, Plus, RotateCcw, Ruler, Search, Send, Settings, ShieldCheck, ShoppingBag, ShoppingCart, SlidersHorizontal, Sun, Tag, Ticket, Trash2, TrendingUp, Truck, Undo2, Upload, User, UserPlus, Wallet, ZoomIn,
  Award, Brain, CornerDownRight, EllipsisVertical, ExternalLink, FolderClosed, LayoutTemplate, Megaphone, Monitor, Printer, RefreshCw, Shirt, Smartphone, Store, Users, X, type LucideIcon,
} from 'lucide-react';

/* The icon set is Lucide (plan 2026-12-02-frontend-libraries): the names the pages use stay the same and map to Lucide
   components here. Lucide no longer ships brand marks, so the four social links keep their own outline drawings. Size,
   stroke and colour still come from the CSS (style.css: svg 21px, stroke 1.5, currentColor), which overrides Lucide's
   width / height / stroke-width attributes. The hang tag (Tag) is still the mark for personal picks and AI. */
const LUCIDE: Record<string, LucideIcon> = {
  search: Search, 'zoom-in': ZoomIn, user: User, heart: Heart, bag: ShoppingBag, cart: ShoppingCart, arrow: ArrowRight,
  'arrow-up': ArrowUp, 'arrow-down': ArrowDown, 'chevron-down': ChevronDown, 'arrow-diagonal': ArrowUpRight, 'external-link': ExternalLink, close: X, edit: Pencil, restore: RotateCcw,
  archive: Archive, 'filter-off': FunnelX, check: Check, receive: PackagePlus, trend: TrendingUp, menu: Menu, camera: Camera,
  truck: Truck, return: Undo2, trash: Trash2, ruler: Ruler, book: BookText, shield: ShieldCheck, sparkles: Tag, eye: Eye,
  'eye-off': EyeOff, filter: SlidersHorizontal, plus: Plus, logout: LogOut, grid: LayoutGrid, chart: ChartColumn, box: Package,
  settings: Settings, database: Database, upload: Upload, clock: Clock, hand: Hand, pin: MapPin, mail: Mail, sun: Sun, moon: Moon,
  bell: Bell, alert: CircleAlert, chat: MessageSquareText, send: Send, compare: ArrowLeftRight, ticket: Ticket, headset: Headset,
  flame: Flame, cube: Box, award: Award, store: Store, folder: FolderClosed, 'corner-down-right': CornerDownRight,
  // Admin sidebar groups (owner's nine groups, 05/12/2026).
  shirt: Shirt, users: Users, megaphone: Megaphone, brain: Brain, layout: LayoutTemplate, layers: Layers, play: Play, pause: Pause, wallet: Wallet, 'user-plus': UserPlus, expand: Maximize2, shrink: Minimize2, minus: Minus, download: Download,
  // Account › signed-in devices (plan 2026-12-05-session-list).
  phone: Smartphone, monitor: Monitor, print: Printer,
  // Home promises strip: exchanges (owner, 09/12/2026).
  refresh: RefreshCw,
  // A row's quick actions in the admin lists (plan 2026-12-09-admin-reference-ui).
  more: EllipsisVertical,
};

const BRAND_PATHS: Record<string, string> = {
  // Footer social links (21/11/2026), drawn as outlines like the rest of the set.
  facebook: '<path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15V3Z"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".6"/>',
  tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.6 2.1 4.3 5 4.6"/>',
  youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9.2 5 2.8-5 2.8V9.2Z"/>',
  // The assistant's "send a photo" button (owner, 10/12/2026, after a screenshot): a filled picture with mountains, the
  // Material "image" glyph (Apache 2.0). Filled by an inline style, since the CSS draws every icon as an unfilled outline.
  photo: '<path style="fill:currentColor;stroke:none" d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2ZM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5Z"/>',
};

export function Icon({ name, className = '' }: { name: string; className?: string }) {
  const brand = BRAND_PATHS[name];
  if (brand) return <svg className={className} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: brand }} />;
  const Glyph = LUCIDE[name] ?? Tag;
  return <Glyph className={className || undefined} aria-hidden="true" focusable="false" />;
}

export function FacebookMark() {
  return (
    <svg className="facebook-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#1877F2" stroke="none" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.09 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.7 4.53-4.7 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.96.93-1.96 1.89v2.27h3.32l-.53 3.49h-2.79V24C19.61 23.09 24 18.1 24 12.07Z" />
      <path fill="#fff" stroke="none" d="M16.67 15.56l.53-3.49h-3.32V9.8c0-.96.47-1.89 1.96-1.89h1.51V4.95s-1.37-.24-2.68-.24c-2.74 0-4.53 1.67-4.53 4.7v2.66H7.08v3.49h3.05V24a12.1 12.1 0 0 0 3.74 0v-8.44h2.8Z" />
    </svg>
  );
}

export function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" stroke="none" d="M22.5 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8Z" />
      <path fill="#34A853" stroke="none" d="M12 23c3 0 5.5-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" stroke="none" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.2a11 11 0 0 0 0 9.8l3.6-2.8Z" />
      <path fill="#EA4335" stroke="none" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4Z" />
    </svg>
  );
}
