export type CurrencyCode = 'UZS' | 'USD' | 'EUR';
export type PaymentProvider = 'payme' | 'click' | 'uzum' | 'stripe' | 'manual_verified';
export type PaymentOrderStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';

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

export interface PaymentOrderRow {
  id: string;
  user_id: string;
  package_id: string;
  provider: PaymentProvider;
  currency: CurrencyCode;
  amount_minor: number;
  yadro_amount: number;
  bonus_yadro: number;
  status: PaymentOrderStatus;
  created_at: string;
  paid_at: string | null;
}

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

/** Converts package prices to integer minor units for exact accounting (no floats). */
export function getPackagePriceMinor(pkg: YadroPackage, currency: CurrencyCode): number {
  if (currency === 'UZS') return Math.max(0, Math.trunc(pkg.price_uzs_tiyin));
  if (currency === 'USD') return Math.max(0, Math.trunc(pkg.price_usd_cents));
  return Math.max(0, Math.trunc(pkg.price_eur_cents));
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
