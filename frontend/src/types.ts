export interface Variant { id: number; size: string; color: string; stock: number }

export interface Product {
  id: number; name: string; description: string; price: number; original_price: number | null;
  gender: string; color: string; material: string; style: string; thumbnail: string;
  /** Xuân, Hạ, Thu, Đông or Quanh năm (format.ts SEASONS). */
  season: string;
  category_id: number; brand_id: number; category: string; brand: string; stock: number;
  created_at: string; is_new: boolean; variants: Variant[]; images: string[];
  rating?: number | null; review_count?: number; simulated_review_count?: number; sold?: number; simulated_sold?: number;
  /** What a shopper pays now: `price` less a running sale program (plan 2026-12-05-admin-l3-sales-campaigns). Older payloads lack it. */
  current_price?: number; sale_program?: SaleBadge | null;
  score?: number; reason?: string; clip_text?: string;
  /** Products sharing a design code are the colours of one design; `colors` lists them (product page only). */
  design_code?: string | null; colors?: { id: number; color: string; name: string; thumbnail: string }[];
  warranty_days?: number | null;
  /** Why the design is on a recommendation list; see app/ai/reasons.py. */
  reason_code?: string;
  /** The history item that contributed most to this recommendation. */
  because?: { id: number; name: string; thumbnail: string; action: string; signal: 'behaviour' | 'visual' | 'sequence'; similarity: number };
  /** Hybrid only: share of the final score coming from behaviour (CF) and from the image/text model (CLIP). */
  parts?: { behaviour: number; visual: number };
  matched?: string[]; similarity?: number; notes?: string[];
}

export interface Preferences { gender?: string; style?: string; color?: string; budget?: number }

export interface User {
  id: number; full_name: string; email: string; username: string | null; phone: string | null; avatar: string | null;
  role: 'admin' | 'user'; google_linked: boolean; facebook_linked: boolean; has_password: boolean; preferences: Preferences;
}

/** A voucher as a shopper sees it (plan 2026-12-03-account-small-apis): `remaining` is null when uses are unlimited. */
/** One signed-in device of this account (GET /api/auth/sessions); `id` names the session but cannot sign in. */
export interface SignedInDevice { id: string; device: string; created_at: string | null; last_seen_at: string | null; current: boolean }
export interface WalletVoucher { code: string; description: string; kind: 'percent' | 'fixed' | 'shipping'; value: number; min_order: number; max_discount: number | null; expires_at: string | null; remaining: number | null }
export interface VoucherWallet { available: WalletVoucher[]; used: (WalletVoucher & { order_id: number; used_at: string })[]; expired: WalletVoucher[] }
export interface ReviewToWrite { product_id: number; name: string; thumbnail: string; order_id: number; delivered_at: string | null }
export interface WrittenReview { id: number; product_id: number; name: string; thumbnail: string; active: boolean; rating: number; comment: string; image: string | null; status: string; status_label: string; created_at: string }
export interface MyReviews { pending: ReviewToWrite[]; written: WrittenReview[] }

export interface CartItem { id: number; quantity: number; size: string; stock: number; variant_id: number; product: Product }
export interface Cart { items: CartItem[]; total: number; shipping: number; count: number }
export const EMPTY_CART: Cart = { items: [], total: 0, shipping: 0, count: 0 };

export interface Named { id: number; name: string; description: string; count?: number; parent_id?: number | null }
/** A collection in the admin (plan 2026-12-05-admin-l2-categories-collections); `on_sale` counts its designs on sale. */
export interface AdminCollection { id: number; slug: string; name: string; description: string; cover_image: string | null; active: boolean; position: number; created_at: string; product_ids: number[]; on_sale: number }
/** A collection on show in the shop: without a cover of its own, `cover_image` is its first design's photo. */
export interface CollectionCard { slug: string; name: string; description: string; cover_image: string; count: number }
export interface CollectionDetail extends Omit<CollectionCard, 'count'> { items: Product[] }
export interface Providers {
  google: boolean; facebook: boolean; email_delivery: boolean; vietqr?: boolean; payos?: boolean;
  mobile_google?: boolean; mobile_facebook?: boolean;
  assistant_llm?: boolean; assistant_provider?: 'gemini' | 'nvidia' | null;
}

export interface ProductPage { items: Product[]; total: number; page: number; pages: number }
export interface Review { id: number; name: string; rating: number; comment: string; created_at: string; simulated?: boolean; image?: string | null; mine?: boolean; verified_purchase?: boolean }
export interface OwnProductReview { rating: number; comment: string; image: string | null; status: string }
export interface ProductReviews {
  items: Review[];
  summary: { total: number; average: number | null; counts: number[]; photos: number; simulated: number };
  own: OwnProductReview | null;
}
export interface Recommendations { items: Product[]; method: string; status: string; clip_ready: boolean; alpha: number; effective_alpha: number; message: string; experiment_group?: 'A' | 'B' | null }
export interface Similar { items: Product[]; status: string; message: string }
export interface RecHistory { items: (Product & { method: string; recommended_at: string })[] }
export interface SemanticResult {
  items: Product[]; prompt: string; terms: { vi: string; en: string }[]; status: 'clip' | 'attribute_fallback'; model: string;
  filters: { category?: string; color?: string; audience?: string; style?: string; kind?: string[] };
}
export interface OutfitSlot { slot: string; options: (Product & { notes: string[]; parts: { visual: number; color: number; style: number } })[] }
export interface Outfit { anchor: Product; slots: OutfitSlot[]; total: number; status: 'clip' | 'rules'; message: string }
/** Shop the Look (/api/looks): a main piece and the best piece per slot, scored like the outfit above. */
export interface LookItem extends Product { slot: string }
export interface Look { id: number; number: number; title: string; audience: string | null; style: string; season: string; items: LookItem[]; total: number; status: 'clip' | 'rules'; cutout?: string | null }
export interface LookPage { looks: Look[]; message: string }

export type WarrantyStatus = 'active' | 'expiring' | 'expired' | 'none' | 'unknown';
export type WarrantyRequestStatus = 'pending' | 'processing' | 'resolved' | 'rejected';
export interface WarrantyRequest {
  id: number; order_item_id: number; quantity: number; reason: string; status: WarrantyRequestStatus;
  note: string; created_at: string; updated_at: string; next: WarrantyRequestStatus[];
}
export interface OrderWarranty {
  status: WarrantyStatus; quantity: number; warranty_days: number | null; delivered_at: string | null;
  expires_at: string | null; days_left: number | null; requests: WarrantyRequest[];
}
export interface OrderItem { id?: number; product_id?: number; name: string; thumbnail: string; size: string; color?: string; quantity: number; unit_price: number; snapshot?: boolean; warranty?: OrderWarranty | null }
export interface OrderEvent { status: string; note: string; created_at: string; kind?: 'order' | 'payment' | 'return' | null }
export interface Order {
  id: number; total: number; status: string; full_name: string; phone: string; address: string; created_at: string; items: OrderItem[];
  discount?: number; shipping?: number; voucher_code?: string | null; payment_method?: 'cod' | 'vietqr' | 'payos'; payment_status?: string;
  points_used?: number; points_discount?: number;
  events?: OrderEvent[]; cancellable?: boolean;
  /** On its way ("Đang giao"): the customer confirms receipt (owner, 18/12/2026, only they complete an order), else it
   *  completes by itself at auto_complete_at (UTC). */
  receivable?: boolean; auto_complete_at?: string | null;
  /** Online orders awaiting payment: after this time (UTC) the order is cancelled and its stock released. */
  pay_before?: string | null;
  /** Delivered orders (plan 2026-12-03-account-addresses-returns-points): until when a return can be asked (null: not now),
   *  whether one is open, and the pieces of each line (by order item id) still returnable. */
  return_until?: string | null; return_open?: boolean; returnable?: Record<string, number>; sizes?: Record<string, { size: string; in_stock: boolean }[]>;
}
export interface VietQRPaymentEvidence {
  bank_reference: string; amount: number; transfer_content: string; transferred_at: string;
  confirmed_at: string; confirmed_by_id: number | null; confirmed_by_label: string;
}
export interface AdminOrder extends Order {
  items: (OrderItem & { design_code?: string | null })[];
  customer_email?: string | null;
  transaction_code?: string;
  payment_link_code?: string | null;
  payment_evidence?: VietQRPaymentEvidence | null;
  return_requests?: { id: number; status: ReturnStatus }[];
}
export type ReturnStatus = 'Chờ duyệt' | 'Đã duyệt' | 'Đã nhận hàng trả' | 'Đã hoàn tiền' | 'Đã đổi hàng' | 'Từ chối' | 'Đã rút';
export interface ReturnLine { order_item_id: number; name: string; thumbnail: string; size: string; color?: string; new_size: string | null; quantity: number; unit_price: number; snapshot?: boolean }
export interface ReturnRequest {
  id: number; order_id: number; kind: 'exchange' | 'refund'; kind_label: string; reason: string; reason_label: string; note: string; image: string | null;
  status: ReturnStatus; refund_amount: number; admin_note: string; items: ReturnLine[]; simulated_refund: boolean; next: ReturnStatus[]; created_at: string; updated_at: string;
  /** Admin list only. */
  customer?: string; email?: string; simulated?: boolean; order_total?: number; payment_method?: string; delivered_at?: string;
}
export interface Tier { key: string; label: string }
export interface PointEntry { id: number; change: number; reason: string; kind: 'order' | 'return' | 'manual' | 'spend' | 'cancel' | 'return-credit'; order_id: number | null; created_by_name: string | null; simulated: boolean; created_at: string }
export interface PointsSummary { balance: number; earned: number; tier: Tier; next: { label: string; need: number } | null; rate: number; redeem_rate: number; entries: PointEntry[] }
export interface Member { id: number; name: string; email: string; simulated: boolean; joined_at: string; balance: number; earned: number; tier: Tier; last_change_at: string | null }
export interface MemberList { rate: number; tiers: { key: string; label: string; from: number }[]; members: Member[] }
export interface VietQRInfo { image_url: string; bank: string; account_no: string; account_name: string; amount: number; content: string }
export interface ShippingZone { key: string; label: string; fee: number; days: string; provinces: string[] }
export interface PlacedOrder { id: number; total: number; shipping: number; discount: number; payment_url?: string; vietqr?: VietQRInfo; payment_error?: string; address_saved?: boolean }
export interface VoucherPreview { code: string; description: string; discount: number; shipping_discount: number; subtotal: number; shipping: number; total: number }
export interface Voucher { id: number; code: string; description: string; kind: 'percent' | 'fixed' | 'shipping'; value: number; min_order: number; max_discount: number | null; usage_limit: number | null; used_count: number; active: boolean; expires_at?: string | null; expires_on?: string | null }
export interface AppNotification { id: number; kind: string; title: string; body: string; read: boolean; product_id: number | null; order_id: number | null; created_at: string }
export interface Analytics {
  days: number; funnel: { stage: string; users: number }[]; orders: number; revenue: number; average_order_value: number; discount_total: number;
  shipping_total: number; cancelled: number; cancel_rate: number; revenue_by_day: { date: string; total: number }[];
  top_products: { id: number; name: string; quantity: number; revenue: number }[];
  payments: Record<string, number>; vouchers: Record<string, number>; recommendation_revenue: number; recommendation_share: number;
  recommendation_by_slot: Record<string, number>; simulated: boolean;
  /** Thống kê › Doanh thu (plan 2026-12-09-admin-reference-ui, G2). Admin accounts are never among the customers. Older servers lack these. */
  top_customers?: { id: number; name: string; email: string; simulated: boolean; orders: number; revenue: number }[];
  recent_orders?: { id: number; full_name: string; total: number; status: string; payment_method: string; created_at: string }[];
  store_summary?: { products_on_sale: number; average_rating: number | null; reviews: number; buyers: number; returning: number; returning_rate: number | null };
  /** The last six Việt Nam months, this one last; `revenue_target` is null when the owner has set none. */
  monthly_revenue?: { month: string; total: number }[];
  revenue_target?: number | null;
}

/** Cài đặt › Ngưỡng và mục tiêu (GET /api/admin/thresholds): 0 as the target means none. */
export interface Thresholds { low_stock_product: number; low_stock_size: number; revenue_target_monthly: number }

export interface Storefront {
  total: number; genders: Record<string, number>; categories: { id: number; name: string; count: number }[];
  styles: Record<string, number>; colors: string[]; brands: number; price_range: { min: number; max: number };
  /** Designs on sale per season, every season listed (0 when empty). */
  seasons: Record<string, number>;
}
export interface JournalItem { slug: string; title: string; category: string; image: string; minutes: number; intro: string }
export interface JournalArticle extends JournalItem { sections: [string, string][]; cta: string; href: string }
/** An article in the admin (plan 2026-12-05-admin-l4-site-content): drafts too. */
export interface SaleBadge { name: string; kind: 'flash' | 'program'; percent: number; ends_at: string }
export interface CurrentSale { id: number; name: string; kind: 'flash' | 'program'; percent: number; starts_at: string; ends_at: string; running: boolean; products: number }
export interface AdminSaleProgram {
  id: number; name: string; kind: 'flash' | 'program'; percent: number; active: boolean; starts_at: string; ends_at: string;
  status: 'upcoming' | 'running' | 'ended' | 'off'; created_by_name: string; created_at: string; product_ids: number[];
  products: { id: number; name: string; thumbnail: string; price: number; active: boolean; sale_price: number }[];
}
export type CampaignAudience = 'newsletter' | 'all' | 'chua-mua' | 'moi' | 'than-thiet' | 'vip' | 'lau-khong-quay-lai';
export interface AdminCampaign {
  id: number; name: string; subject: string; body: string; audience: CampaignAudience; audience_label: string; voucher_code: string | null;
  status: 'draft' | 'sent'; recipients: number; sent_at: string | null; created_by_name: string; created_at: string; simulated: true;
  results: { orders: number; revenue: number } | null;
}
export interface AdminArticle extends JournalArticle { id: number; status: 'draft' | 'published'; created_by_name: string; published_at: string | null; updated_at: string; created_at: string }
// `edited`: rewritten (or made) in Quản trị › Trang tĩnh; it then has an opening paragraph and headed sections, shown plain
// in place of the designed layout (plan 2026-12-05-admin-l6-suppliers-menu-pages).
export interface InfoPage { title: string; content: string; edited: boolean; intro?: string; sections?: [string, string][] }

export interface ModelRun { id: number; kind: string; status: 'running' | 'completed' | 'failed'; message: string; result: unknown; created_at: string; finished_at: string | null }
export interface EmbeddingHealth {
  valid: number; total: number; missing: number; stale: number; text_only: number; dimension: number; model: string; updated_at: string | null;
  needs_update: { id: number; name: string; reason: string }[];
}
export interface CFStats {
  engine: string; interactions: number; users: number; items: number; catalog: number; sparsity: number; weights: Record<string, number>;
  cached: boolean; cached_models: number; last_rebuild: { id: number; status: string; at: string } | null;
}
export interface AIStatus { model: string; device: string; products: number; embeddings: number; ready: boolean; alpha: number; runs: ModelRun[]; embedding_health: EmbeddingHealth; cf: CFStats }
export interface AuditEntry { id: number; at: string; by: string; area: 'hybrid' | 'model' | 'experiment' | 'job' | 'import' | 'order' | 'product' | 'user' | 'voucher' | 'review' | 'notification' | 'media' | 'settings' | 'inventory' | 'collection' | 'content' | 'sale'; summary: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; run_id?: number; reverts?: number }
export interface SettingsOverview {
  appearance: { frontend: string; theme: string };
  operations: { free_shipping_from: number; zones: number; payment_timeout_minutes: number; vietqr: boolean; payos: boolean; email: boolean; google_login: boolean; facebook_login: boolean };
  security: { cookie_secure: boolean; cookie_samesite: string; session_days: number; rate_limit_per_minute: number; ai_rate_limit_per_minute: number; max_upload_mb: number; cors_origins: number };
  ai: { clip_model: string; clip_device: string; alpha: number };
  // Cài đặt › Tích hợp (plan 2026-12-05-admin-settings-reconciliation): key names and callback addresses, never secret values.
  integrations: { key: string; name: string; purpose: string; configured: boolean; env: string[]; missing: string; facts: [string, string][] }[];
}
export type NoticeSettings = Record<'order_email' | 'price_drop' | 'back_in_stock' | 'favorite_email' | 'review_result' | 'contact_email', boolean>;
export interface ImportReport {
  rows: { line: number; name: string; status: 'new' | 'duplicate' | 'error' | 'added'; errors: string[]; notes: string[] }[];
  new: number; duplicates: number; errors: number; added?: number;
}
export interface InteractionSummary {
  days: number; weights: Record<string, number>; events: number; simulated: number; rules: string[]; folded: number; timezone: string;
  funnel: { stage: string; users: number; events: number }[]; daily: { date: string; view: number; favorite: number; cart: number; purchase: number }[];
}
export interface DataHealth {
  interactions: number; real_interactions: number; simulated_interactions: number; real_last_30d: number; users_with_history: number; real_users_with_history: number;
  cold_users: number; cold_user_limit: number; items_with_history: number; items_total: number; density: number; embeddings: number;
}
export interface Segment { users: number; ndcg_at_k: number | null; hit_rate_at_k: number | null }
export interface EvalRow {
  model_name: string; k: number; precision_at_k: number; recall_at_k: number; ndcg_at_k: number; hit_rate_at_k: number; coverage: number; inference_time_ms: number;
  novelty?: number; diversity?: number; segments?: { cold: Segment; warm: Segment };
  by_k?: Record<string, { ndcg_at_k: number; hit_rate_at_k: number; recall_at_k: number; precision_at_k: number }>;
}
export interface Confidence {
  method: string; resamples: number; seed: number; users: number; k: number;
  per_method: Record<string, { ndcg_at_k: [number, number]; hit_rate_at_k: [number, number] }>;
  pairs: { a: string; b: string; diff: number; ci: [number, number]; share_positive: number; significant: boolean; wins: number; losses: number; ties: number }[];
}
export interface GlobalSplit {
  cutoff: string; quantile: number; users: number; train_interactions: number; k: number; note: string;
  methods: Record<string, { ndcg_at_k: number; hit_rate_at_k: number }>; confidence: Confidence;
}
export interface Leakage { test_item_in_train: number; same_user_after_cutoff: number; other_users_later_share: number; alpha_selected_on: string; fit_on: string }
export interface ShortHistory { rows: { n: number; users: number; methods: Record<string, { ndcg_at_k: number; hit_rate_at_k: number }> }[]; k: number; hybrid_included: boolean; note: string }
export interface EvalResult {
  results: EvalRow[]; users: number; train_interactions: number; test_interactions: number; simulated: boolean; protocol: string; latency_scope: string; alpha: number; engine?: string; gamma?: number;
  real_interactions?: number;
  leakage?: Leakage; short_history?: ShortHistory; confidence?: Confidence; global_split?: GlobalSplit | null;
  alpha_sweep?: { rows: { alpha: number; ndcg_at_k: number; hit_rate_at_k: number }[]; best_alpha: number; users: number; train_interactions: number } | null;
  diversity_tradeoff?: { mmr_lambda: number; configured: boolean; ndcg_at_k: number; hit_rate_at_k: number; diversity: number; coverage: number }[];
  run_info?: { clip_model: string; catalog: number; seed: number; cold_threshold: number; config: Record<string, unknown>; relevance: string; candidates: string; filters: string;
    snapshot: { interactions: number; last_id: number; from: string | null; to: string | null } };
}
export interface EvalRun extends Omit<ModelRun, 'result'> { result: EvalResult }
export interface Methodology {
  serving: { version: string; interactions_last_id: number; catalog: number; clip_model: string; embeddings_valid: number; embeddings_updated_at: string | null; engine: string; gamma: number; markov_weight: number; text_weight: number; alpha: number };
  stages: { key: string; title: string; status: 'ok' | 'warn' | 'error' | 'info'; detail: string; task: { id: number; status: string; message: string; at: string } | null }[];
  online: [string, string][];
  sections: { id: string; title: string; rows: [string, string][] }[];
  reasons: Record<string, { label: string; rule: string; where: string }>;
  limitations: string[];
  evaluation: { id: number; created_at: string; result: EvalResult } | null;
}
export interface Dashboard {
  users: number; orders: number; interactions: number; embeddings: number; products: number; revenue: number; alpha: number; simulated_interactions: number;
  events: { name: string; count: number }[]; revenue_chart: { date: string; total: number }[];
  popular: (Product & { interactions_score: number })[]; runs: ModelRun[];
  /** What to act on: orders to ship, bank transfers to confirm, designs with few units left. */
  attention: { to_ship: number; transfers: number; low_stock_count: number; low_stock_limit: number; low_stock: { id: number; name: string; thumbnail: string; stock: number }[]; embeddings_missing: number;
    /** Designs with a sold-out size while another size is left (01/12/2026). */
    size_out_count: number; size_out: { id: number; name: string; thumbnail: string; sizes: string[]; stock: number }[] };
  recommender: { embeddings: number; products: number; failed_runs_today: number; experiment: { enabled: boolean; name: string; a: string; b: string };
    evaluation: { id: number; created_at: string; k: number; users: number; simulated: boolean; best: string; hybrid_minus_cf: number | null } | null };
  recent_orders: { id: number; full_name: string; total: number; status: string; created_at: string }[];
  conversion_30d: { viewers: number; buyers: number; rate: number | null; days: number };
}
/** One figure of the overview: this period, the period before (same length) and one value per day (plan 2026-12-03-admin-dashboard-charts). */
export interface OverviewFigure { value: number | null; previous: number | null; series: number[] }
export interface Overview {
  days: number; from: string; to: string; simulated: boolean;
  kpis: Record<'revenue' | 'orders' | 'new_users' | 'views' | 'conversion' | 'recommendation_revenue', OverviewFigure>;
  daily: { date: string; revenue: number; orders: number; views: number; favorites: number; carts: number; purchases: number; buyers: number }[];
  monthly_revenue: { month: string; total: number }[];
  revenue_by_category: { name: string; total: number }[];
  best_seller: { id: number; name: string; thumbnail: string; price: number; sold: number; revenue: number; stock: number } | null;
  business?: {
    net_revenue: OverviewFigure;
    orders: OverviewFigure;
    new_customers: OverviewFigure;
    monthly_net_revenue: Overview['monthly_revenue'];
    order_statuses: { status: string; count: number }[];
    best_sellers: { id: number; name: string; sold: number }[];
  };
  most_viewed: { id: number; name: string; thumbnail: string; views: number }[];
  searches: { top: { query: string; count: number; zero_share: number }[]; searches: number; zero_results: number; simulated: boolean };
  recent_orders: { id: number; full_name: string; total: number; status: string; created_at: string; items: string[] }[];
}
export interface NewsletterSubscriber { id: number; email: string; user_id: number | null; created_at: string }
export interface AdminUser { id: number; name: string; email: string; username: string | null; phone: string | null; email_verified: boolean; google_linked: boolean; facebook_linked: boolean; role: User['role']; simulated: boolean; created_at: string; orders?: number;
  locked?: boolean; locked_at?: string | null; locked_reason?: string | null; account_state?: 'active' | 'locked' | 'pending_review'; stored_role?: string | null;
  /** Orders not cancelled, their money and the last of them (customer groups, plan 2026-12-05-admin-backlog-m). */
  kept_orders?: number; spent?: number; last_order_at?: string | null;
  /** Default saved address, else the latest order's delivery line (province then empty). Owner, 09/12/2026. */
  province?: string; address?: string }
export interface AdminEvent {
  id: number; user: string; product: string; type: string; weight: number; simulated: boolean; internal?: boolean; created_at: string;
  source?: string | null; order_id?: number | null; purchase_order_code?: string | null;
}
export interface ModelConfig {
  engine: string; gamma: number; markov_weight: number; text_weight: number; image_weight: number; cold_ramp: boolean; mmr_lambda: number;
  als: { factors: number; regularization: number; confidence: number }; ease: { regularization: number }; rp3beta: { alpha: number; beta: number };
  presets?: Record<'original' | 'shop' | 'amazon', Omit<ModelConfig, 'presets'>>;
}
export interface OnlineSummary { impressions: number; clicks: number; ctr: number; conversions: number; conversion_rate: number; visitors: number; users?: number; purchases?: number; dismissals?: number }
export interface OnlineMetrics {
  days: number; total_events: number; simulated: boolean;
  experiment: { enabled: boolean; a: string; b: string; started_at: string | null; stopped_at?: string | null; name?: string; hypothesis?: string };
  design?: { unit: string; split: string; slot: string; primary_metric: string; guardrails: string; stopping: string };
  arms: { A: OnlineSummary & { method: string }; B: OnlineSummary & { method: string }; test: { z: number; p_value: number } | null } | null;
  slots: (OnlineSummary & { slot: string; method: string })[];
}
export interface DatasetInfo {
  products: number; valid_images: number; simulated_users: number; simulated_interactions: number; source: string; csv_columns: string[]; health: DataHealth;
  quality: { missing: Record<'image' | 'description' | 'material' | 'clip_text' | 'variants_in_stock', number>; latest_product: string | null; latest_interaction: string | null;
    latest_real_interaction: string | null; latest_embedding: string | null; schema_version: string | null };
}

/** One answer of the shop assistant (POST /api/assistant, plan 2026-12-02-shop-assistant-chatbot). */
export interface AssistantReply {
  reply: string; products: Product[]; links: { label: string; href: string }[]; chips: string[];
  intent: string; source: 'rules' | 'gemini' | 'nvidia';
  conversation_id?: string; conversation_reset?: boolean;
  actions?: { type: 'choose_size'; product_id: number; size: string | null }[];
}
// Address book (plan 2026-12-03-account-addresses-returns-points, part A).
export interface Address { id: number; full_name: string; phone: string; province: string; address: string; is_default: boolean; created_at: string; updated_at: string }
export interface AddressBook { limit: number; addresses: Address[] }
