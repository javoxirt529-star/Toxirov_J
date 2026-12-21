import { supabase, configured } from './supabase';

export type CurrencyCode = 'UZS' | 'USD' | 'EUR';
export type PaymentProvider = 'payme' | 'click' | 'uzum' | 'stripe' | 'manual_verified';
export type PaymentOrderStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';

export type ShopCategory =
  | 'coins'
  | 'premium_currency'
  | 'skins'
  | 'cores'
  | 'special_items'
  | 'bundles'
  | 'vip_premium';

export interface YadroPackage {
  id: string;
  title: string;
  yadro_amount: number;
  bonus_yadro: number;
  price_uzs_tiyin: number;
  price_usd_cents: number;
  price_eur_cents: number;
  active: boolean;
  sort_order: number;
}

export interface ShopProduct {
  id: string;
  category: ShopCategory;
  title: string;
  description: string;
  image_url?: string | null;
  price_uzs_tiyin: number;
  price_usd_cents: number;
  price_eur_cents: number;
  yadro_price?: number | null;
  coins_price?: number | null;
  discount_percent: number;
  rewards: {
    yadro?: number;
    bonus_yadro?: number;
    coins?: number;
    xp?: number;
    vip_days?: number;
    skin_id?: number;
    collectible?: string;
  };
  max_per_user?: number | null;
  available_from?: string | null;
  available_until?: string | null;
  active: boolean;
  sort_order: number;
}

export interface PaymentOrderRow {
  id: string;
  user_id: string;
  package_id: string | null;
  product_id?: string | null;
  product_category?: string | null;
  provider: PaymentProvider;
  currency: CurrencyCode;
  amount_minor: number;
  yadro_amount: number;
  bonus_yadro: number;
  status: PaymentOrderStatus;
  is_sandbox?: boolean;
  failure_reason?: string | null;
  created_at: string;
  paid_at: string | null;
}

export interface CreateOrderResponse {
  order_id: string;
  status: PaymentOrderStatus;
  provider: PaymentProvider;
  currency: CurrencyCode;
  amount_minor: number;
  product_id: string;
  is_sandbox: boolean;
  checkout_url: string | null;
  idempotent_replay: boolean;
}

export const SHOP_CATEGORIES: ShopCategory[] = [
  'coins',
  'premium_currency',
  'skins',
  'cores',
  'special_items',
  'bundles',
  'vip_premium'
];

export const SHOP_CATEGORY_LABELS: Record<ShopCategory, string> = {
  coins: 'Tangalar',
  premium_currency: 'YADRO',
  skins: 'Skinlar',
  cores: 'Yadrolar',
  special_items: 'Maxsus buyumlar',
  bundles: 'To‘plamlar',
  vip_premium: 'VIP / Premium'
};

export const PAYMENT_STATUS_LABELS: Record<PaymentOrderStatus, string> = {
  pending: 'Kutilmoqda',
  paid: 'To‘langan',
  failed: 'Xato',
  cancelled: 'Bekor qilingan',
  refunded: 'Qaytarilgan'
};

export const PAYMENT_PROVIDER_LABELS: Record<PaymentProvider, string> = {
  payme: 'Payme',
  click: 'Click',
  uzum: 'Uzum Pay',
  stripe: 'Stripe',
  manual_verified: 'Tasdiqlangan'
};

export interface CheckoutProviderOption {
  id: Exclude<PaymentProvider, 'manual_verified'>;
  name: string;
  region: string;
  currencies: CurrencyCode[];
  description: string;
}

export const CHECKOUT_PROVIDERS: CheckoutProviderOption[] = [
  {
    id: 'payme',
    name: 'Payme',
    region: 'O‘zbekiston',
    currencies: ['UZS'],
    description: 'Uzcard / Humo kartalari orqali xavfsiz Payme sahifasi.'
  },
  {
    id: 'click',
    name: 'Click',
    region: 'O‘zbekiston',
    currencies: ['UZS'],
    description: 'Click Up / Uzcard / Humo tezkor to‘lov sahifasi.'
  },
  {
    id: 'uzum',
    name: 'Uzum Pay',
    region: 'O‘zbekiston',
    currencies: ['UZS'],
    description: 'Uzum bank va mahalliy kartalar orqali to‘lov.'
  },
  {
    id: 'stripe',
    name: 'Stripe',
    region: 'Xalqaro',
    currencies: ['USD', 'EUR'],
    description: 'Visa / Mastercard xalqaro tokenizatsiya to‘lovi.'
  }
];

/** Converts package prices to integer minor units for exact accounting (no floats). */
export function getPackagePriceMinor(pkg: YadroPackage, currency: CurrencyCode): number {
  if (currency === 'UZS') return Math.max(0, Math.trunc(pkg.price_uzs_tiyin));
  if (currency === 'USD') return Math.max(0, Math.trunc(pkg.price_usd_cents));
  return Math.max(0, Math.trunc(pkg.price_eur_cents));
}

export function getProductBaseMinor(prod: ShopProduct, currency: CurrencyCode): number {
  if (currency === 'UZS') return Math.max(0, Math.trunc(prod.price_uzs_tiyin));
  if (currency === 'USD') return Math.max(0, Math.trunc(prod.price_usd_cents));
  return Math.max(0, Math.trunc(prod.price_eur_cents));
}

/** Exact integer discount calculation matching Postgres floor((base * (100 - pct)) / 100). */
export function computeDiscountedMinor(baseMinor: number, discountPercent: number): number {
  const safeBase = Math.max(0, Math.trunc(baseMinor));
  const safePct = Math.min(90, Math.max(0, Math.trunc(discountPercent)));
  if (safeBase === 0 || safePct === 0) return safeBase;
  return Math.max(1, Math.floor((safeBase * (100 - safePct)) / 100));
}

export function isProductAvailable(prod: ShopProduct, nowMs = Date.now()): boolean {
  if (!prod.active) return false;
  if (prod.available_from && Date.parse(prod.available_from) > nowMs) return false;
  if (prod.available_until && Date.parse(prod.available_until) <= nowMs) return false;
  return true;
}

/** Formats minor units (tiyin / cents) into clean human-readable currency strings. */
export function formatMinorMoney(amountMinor: number, currency: CurrencyCode): string {
  const safe = Math.trunc(amountMinor);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);

  if (currency === 'UZS') {
    const sum = Math.round(abs / 100);
    return `${sign}${sum.toLocaleString('en-US').replace(/,/g, ' ')} UZS`;
  }

  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const symbol = currency === 'USD' ? '$' : '€';
  return `${sign}${symbol}${whole.toLocaleString('en-US')}.${frac}`;
}

/** Strict state-machine guard for order settlement/refund transitions. */
export function canTransitionOrderStatus(
  from: PaymentOrderStatus,
  to: PaymentOrderStatus
): boolean {
  if (from === to) return false;
  if (from === 'pending') return to === 'paid' || to === 'failed' || to === 'cancelled';
  if (from === 'paid') return to === 'refunded';
  return false;
}

export function totalPackageYadro(pkg: Pick<YadroPackage, 'yadro_amount' | 'bonus_yadro'>): number {
  return Math.max(0, Math.trunc(pkg.yadro_amount)) + Math.max(0, Math.trunc(pkg.bonus_yadro));
}

/** Static preview catalog mirroring phase25 seed rows (read-only; real checkout requires live provider keys). */
export const DEFAULT_YADRO_PACKAGES: YadroPackage[] = [
  { id: 'starter_100', title: 'Boshlang‘ich paket', yadro_amount: 100, bonus_yadro: 0, price_uzs_tiyin: 1200000, price_usd_cents: 99, price_eur_cents: 99, active: true, sort_order: 1 },
  { id: 'fighter_500', title: 'Jangchi paketi', yadro_amount: 500, bonus_yadro: 50, price_uzs_tiyin: 5500000, price_usd_cents: 449, price_eur_cents: 399, active: true, sort_order: 2 },
  { id: 'champion_1200', title: 'Chempion paketi', yadro_amount: 1200, bonus_yadro: 180, price_uzs_tiyin: 12000000, price_usd_cents: 999, price_eur_cents: 899, active: true, sort_order: 3 },
  { id: 'legend_3000', title: 'Afsona paketi', yadro_amount: 3000, bonus_yadro: 600, price_uzs_tiyin: 27500000, price_usd_cents: 2299, price_eur_cents: 2099, active: true, sort_order: 4 }
];

/** Multi-category catalog mirroring phase27_shop_drops.sql seeds across all 7 categories. */
export const DEFAULT_SHOP_PRODUCTS: ShopProduct[] = [
  { id: 'coins_1000', category: 'coins', title: '1 000 Tanga', description: 'Sanduq ochish va oddiy buyumlar uchun boshlang‘ich tanga paketi.', price_uzs_tiyin: 900000, price_usd_cents: 79, price_eur_cents: 69, yadro_price: 40, discount_percent: 0, rewards: { coins: 1000 }, active: true, sort_order: 10 },
  { id: 'coins_5500', category: 'coins', title: '5 500 Tanga', description: 'O‘yinchilar orasida eng mashhur tanga to‘plami (+500 bonus).', price_uzs_tiyin: 3900000, price_usd_cents: 329, price_eur_cents: 299, yadro_price: 180, discount_percent: 10, rewards: { coins: 5500 }, active: true, sort_order: 11 },
  { id: 'yadro_150', category: 'premium_currency', title: '150 YADRO', description: 'Do‘kon, skinlar va Elita sanduqlar uchun premium valyuta.', price_uzs_tiyin: 1500000, price_usd_cents: 129, price_eur_cents: 119, discount_percent: 0, rewards: { yadro: 150, bonus_yadro: 15 }, active: true, sort_order: 20 },
  { id: 'yadro_700', category: 'premium_currency', title: '700 YADRO', description: 'Chempionlar tanlovi: +100 bonus YADRO bilan.', price_uzs_tiyin: 6200000, price_usd_cents: 499, price_eur_cents: 449, discount_percent: 12, rewards: { yadro: 700, bonus_yadro: 100 }, active: true, sort_order: 21 },
  { id: 'direct_skin_phoenix', category: 'skins', title: 'Olov Qanot Skin', description: 'To‘g‘ridan-to‘g‘ri xarid: drop kutmasdan kafolatlangan olovli skelet skini.', price_uzs_tiyin: 2900000, price_usd_cents: 249, price_eur_cents: 229, yadro_price: 280, discount_percent: 15, rewards: { skin_id: 22 }, active: true, sort_order: 30 },
  { id: 'direct_skin_titan', category: 'skins', title: 'Titan Zirh Skin', description: 'To‘g‘ridan-to‘g‘ri xarid: og‘ir po‘lat va yaltiroq ko‘k energiya chiziqlari.', price_uzs_tiyin: 4900000, price_usd_cents: 399, price_eur_cents: 369, yadro_price: 420, discount_percent: 0, rewards: { skin_id: 35 }, active: true, sort_order: 31 },
  { id: 'core_ember_pack', category: 'cores', title: 'Olovli Yadro To‘plami', description: 'Kuchaytirilgan 3 ta maxsus Yadro artefakti va +250 YADRO.', price_uzs_tiyin: 3500000, price_usd_cents: 299, price_eur_cents: 269, discount_percent: 10, rewards: { yadro: 250, collectible: 'core_ember_x3' }, active: true, sort_order: 40 },
  { id: 'core_astral_single', category: 'cores', title: 'Astral Yadro', description: 'Noyob kolleksiya yadrosi — profil va inventarda saqlanadi.', price_uzs_tiyin: 1900000, price_usd_cents: 159, price_eur_cents: 149, yadro_price: 160, discount_percent: 0, rewards: { collectible: 'core_astral' }, active: true, sort_order: 41 },
  { id: 'item_xp_scroll', category: 'special_items', title: 'XP Tezlashtirgich (+500 XP)', description: 'Darajangizni darhol ko‘tarish uchun bir martalik XP paketi.', price_uzs_tiyin: 1200000, price_usd_cents: 99, price_eur_cents: 89, yadro_price: 95, coins_price: 1200, discount_percent: 0, rewards: { xp: 500 }, active: true, sort_order: 50 },
  { id: 'item_mythic_aura', category: 'special_items', title: 'Qizil Chaqqon Aura', description: 'Maxsus vizual effekt kolleksiya buyumi.', price_uzs_tiyin: 2400000, price_usd_cents: 199, price_eur_cents: 179, yadro_price: 220, discount_percent: 20, rewards: { collectible: 'effect_crimson_aura' }, active: true, sort_order: 51 },
  { id: 'bundle_starter', category: 'bundles', title: 'Jangchi Start Paketi', description: '500 YADRO + 2 500 Tanga + 400 XP + maxsus kolleksiya belgisi.', price_uzs_tiyin: 5900000, price_usd_cents: 499, price_eur_cents: 449, discount_percent: 25, rewards: { yadro: 500, bonus_yadro: 75, coins: 2500, xp: 400, collectible: 'badge_starter_elite' }, active: true, sort_order: 60 },
  { id: 'vip_30_days', category: 'vip_premium', title: 'VIP Maqom (30 kun)', description: 'VIP nishoni, ustuvor eventlar, har kuni bonus YADRO va +1 000 Tanga.', price_uzs_tiyin: 4500000, price_usd_cents: 399, price_eur_cents: 349, discount_percent: 15, rewards: { vip_days: 30, coins: 1000, yadro: 150 }, active: true, sort_order: 70 }
];

export async function fetchShopProducts(category?: ShopCategory | 'all'): Promise<ShopProduct[]> {
  if (!configured) {
    return DEFAULT_SHOP_PRODUCTS.filter(
      (p) => isProductAvailable(p) && (!category || category === 'all' || p.category === category)
    );
  }
  const { data, error } = await supabase.rpc('get_shop_products', {
    p_category: category && category !== 'all' ? category : null
  });
  if (error || !Array.isArray(data)) {
    return DEFAULT_SHOP_PRODUCTS.filter(
      (p) => isProductAvailable(p) && (!category || category === 'all' || p.category === category)
    );
  }
  return data as ShopProduct[];
}

/**
 * Creates a strictly PENDING payment order using server-side pricing.
 * Never grants items or marks an order paid — settlement happens strictly via verified webhook.
 */
export async function createPaymentOrder(
  productId: string,
  provider: Exclude<PaymentProvider, 'manual_verified'>,
  currency: CurrencyCode,
  idempotencyKey: string
): Promise<CreateOrderResponse> {
  if (!configured) {
    const prod = DEFAULT_SHOP_PRODUCTS.find((p) => p.id === productId);
    if (!prod) throw new Error('Mahsulot topilmadi');
    const base = getProductBaseMinor(prod, currency);
    const amountMinor = computeDiscountedMinor(base, prod.discount_percent);
    return {
      order_id: `sandbox_${Date.now()}`,
      status: 'pending',
      provider,
      currency,
      amount_minor: amountMinor,
      product_id: prod.id,
      is_sandbox: true,
      checkout_url: null,
      idempotent_replay: false
    };
  }
  const { data, error } = await supabase.rpc('create_payment_order', {
    p_product_id: productId,
    p_provider: provider,
    p_currency: currency,
    p_idempotency_key: idempotencyKey
  });
  if (error) throw new Error(error.message);
  return data as CreateOrderResponse;
}
