export interface Variant { id: number; size: string; color: string; stock: number }

export interface Product {
  id: number; name: string; description: string; price: number; original_price: number | null;
  gender: string; color: string; material: string; style: string; thumbnail: string;
  category_id: number; brand_id: number; category: string; brand: string; stock: number;
  created_at: string; is_new: boolean; variants: Variant[]; images: string[];
  rating?: number | null; review_count?: number; simulated_review_count?: number;
  score?: number; reason?: string; clip_text?: string;
  /** The history item that contributed most to this recommendation. */
  because?: { id: number; name: string; thumbnail: string; action: string; signal: 'behaviour' | 'visual' | 'sequence'; similarity: number };
  /** Hybrid only: share of the final score coming from behaviour (CF) and from the image/text model (CLIP). */
  parts?: { behaviour: number; visual: number };
  matched?: string[]; similarity?: number; notes?: string[];
}

export interface Preferences { gender?: string; style?: string; color?: string; budget?: number }

export interface User {
  id: number; full_name: string; email: string; username: string | null; phone: string | null; avatar: string | null;
  role: 'admin' | 'customer'; google_linked: boolean; has_password: boolean; preferences: Preferences;
}

export interface CartItem { id: number; quantity: number; size: string; stock: number; variant_id: number; product: Product }
export interface Cart { items: CartItem[]; total: number; shipping: number; count: number }
export const EMPTY_CART: Cart = { items: [], total: 0, shipping: 0, count: 0 };

export interface Named { id: number; name: string; description: string }
export interface Providers { google: boolean; email_delivery: boolean; vietqr?: boolean; payos?: boolean }

export interface ProductPage { items: Product[]; total: number; page: number; pages: number }
export interface Review { name: string; rating: number; comment: string; created_at: string; simulated?: boolean; image?: string | null }
export interface Recommendations { items: Product[]; method: string; status: string; clip_ready: boolean; alpha: number; effective_alpha: number; message: string; experiment_group?: 'A' | 'B' | null }
export interface Similar { items: Product[]; status: string; message: string }
export interface RecHistory { items: (Product & { method: string; recommended_at: string })[] }
export interface SemanticResult {
  items: Product[]; prompt: string; terms: { vi: string; en: string }[]; status: 'clip' | 'attribute_fallback'; model: string;
  filters: { category?: string; color?: string; audience?: string; style?: string; kind?: string[] };
}
export interface OutfitSlot { slot: string; options: (Product & { notes: string[]; parts: { visual: number; color: number; style: number } })[] }
export interface Outfit { anchor: Product; slots: OutfitSlot[]; total: number; status: 'clip' | 'rules'; message: string }

export interface OrderItem { name: string; thumbnail: string; size: string; quantity: number; unit_price: number }
export interface OrderEvent { status: string; note: string; created_at: string }
export interface Order {
  id: number; total: number; status: string; full_name: string; phone: string; address: string; created_at: string; items: OrderItem[];
  discount?: number; shipping?: number; voucher_code?: string | null; payment_method?: 'cod' | 'vietqr' | 'payos'; payment_status?: string;
  events?: OrderEvent[]; cancellable?: boolean;
  /** Online orders awaiting payment: after this time (UTC) the order is cancelled and its stock released. */
  pay_before?: string | null;
}
export interface VietQRInfo { image_url: string; bank: string; account_no: string; account_name: string; amount: number; content: string }
export interface ShippingZone { key: string; label: string; fee: number; days: string; provinces: string[] }
export interface PlacedOrder { id: number; total: number; shipping: number; discount: number; payment_url?: string; vietqr?: VietQRInfo; payment_error?: string }
export interface VoucherPreview { code: string; description: string; discount: number; shipping_discount: number; subtotal: number; shipping: number; total: number }
export interface Voucher { id: number; code: string; description: string; kind: 'percent' | 'fixed' | 'shipping'; value: number; min_order: number; max_discount: number | null; usage_limit: number | null; used_count: number; active: boolean }
export interface AppNotification { id: number; kind: string; title: string; body: string; read: boolean; product_id: number | null; order_id: number | null; created_at: string }
export interface Analytics {
  days: number; funnel: { stage: string; users: number }[]; orders: number; revenue: number; average_order_value: number; discount_total: number;
  shipping_total: number; cancelled: number; cancel_rate: number; revenue_by_day: { date: string; total: number }[];
  top_products: { id: number; name: string; quantity: number; revenue: number }[];
  payments: Record<string, number>; vouchers: Record<string, number>; recommendation_revenue: number; recommendation_share: number;
  recommendation_by_slot: Record<string, number>; simulated: boolean;
}

export interface Storefront {
  total: number; genders: Record<string, number>; categories: { id: number; name: string; count: number }[];
  styles: Record<string, number>; colors: string[]; brands: number; price_range: { min: number; max: number };
}
export interface JournalItem { slug: string; title: string; category: string; image: string; minutes: number; intro: string }
export interface JournalArticle extends JournalItem { sections: [string, string][]; cta: string; href: string }
export interface InfoPage { title: string; content: string }

export interface ModelRun { id: number; kind: string; status: 'running' | 'completed' | 'failed'; message: string; result: unknown; created_at: string; finished_at: string | null }
export interface EmbeddingHealth {
  valid: number; total: number; missing: number; stale: number; text_only: number; dimension: number; model: string; updated_at: string | null;
  needs_update: { id: number; name: string; reason: string }[];
}
export interface AIStatus { model: string; device: string; products: number; embeddings: number; ready: boolean; alpha: number; runs: ModelRun[]; embedding_health: EmbeddingHealth }
export interface DataHealth {
  interactions: number; real_interactions: number; simulated_interactions: number; real_last_30d: number; users_with_history: number; real_users_with_history: number;
  cold_users: number; cold_user_limit: number; items_with_history: number; items_total: number; density: number; embeddings: number;
}
export interface EvalRow { model_name: string; k: number; precision_at_k: number; recall_at_k: number; ndcg_at_k: number; hit_rate_at_k: number; coverage: number; inference_time_ms: number }
export interface EvalResult { results: EvalRow[]; users: number; train_interactions: number; test_interactions: number; simulated: boolean; protocol: string; latency_scope: string; alpha: number; engine?: string; gamma?: number }
export interface EvalRun extends Omit<ModelRun, 'result'> { result: EvalResult }
export interface Dashboard {
  users: number; orders: number; interactions: number; embeddings: number; products: number; revenue: number; alpha: number; simulated_interactions: number;
  events: { name: string; count: number }[]; revenue_chart: { date: string; total: number }[];
  popular: (Product & { interactions_score: number })[]; runs: ModelRun[];
  /** What to act on: orders to ship, bank transfers to confirm, designs with few units left. */
  attention: { to_ship: number; transfers: number; low_stock_count: number; low_stock_limit: number; low_stock: { id: number; name: string; thumbnail: string; stock: number }[]; embeddings_missing: number };
}
export interface AdminUser { id: number; name: string; email: string; username: string | null; phone: string | null; email_verified: boolean; google_linked: boolean; role: string; simulated: boolean; created_at: string }
export interface AdminEvent { id: number; user: string; product: string; type: string; weight: number; simulated: boolean; created_at: string }
export interface ModelConfig {
  engine: string; gamma: number; markov_weight: number; text_weight: number;
  als: { factors: number; regularization: number; confidence: number }; ease: { regularization: number }; rp3beta: { alpha: number; beta: number };
  presets?: Record<'original' | 'amazon', Omit<ModelConfig, 'presets'>>;
}
export interface OnlineSummary { impressions: number; clicks: number; ctr: number; conversions: number; conversion_rate: number; visitors: number }
export interface OnlineMetrics {
  days: number; total_events: number; simulated: boolean;
  experiment: { enabled: boolean; a: string; b: string; started_at: string | null };
  arms: { A: OnlineSummary & { method: string }; B: OnlineSummary & { method: string }; test: { z: number; p_value: number } | null } | null;
  slots: (OnlineSummary & { slot: string; method: string })[];
}
export interface DatasetInfo { products: number; valid_images: number; simulated_users: number; simulated_interactions: number; source: string; csv_columns: string[]; health: DataHealth }
