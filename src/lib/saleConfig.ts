import { supabase, configured } from './supabase';

export type SaleScope = 'skins' | 'drops' | 'products';

export interface GlobalSaleConfig {
  enabled: boolean;
  title: string;
  percent: number; // 0..90 integer
  endsAt: string | null; // ISO string or null (no expiration)
  applyToSkins: boolean;
  applyToDrops: boolean;
  applyToProducts: boolean;
  updatedAt: string;
}

export const GLOBAL_SALE_STORAGE_KEY = 'pl_global_sale_v1';
export const SALE_CHANGED_EVENT = 'pl_sale_changed';
export const MAX_SALE_PERCENT = 90;

export const DEFAULT_GLOBAL_SALE: GlobalSaleConfig = {
  enabled: false,
  title: 'Yangi Yil aksiyasi',
  percent: 50,
  endsAt: null,
  applyToSkins: true,
  applyToDrops: true,
  applyToProducts: true,
  updatedAt: new Date(0).toISOString()
};

function sanitizePercent(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.min(MAX_SALE_PERCENT, Math.max(0, Math.round(num)));
}

function normalizeSaleConfig(raw: Partial<GlobalSaleConfig> | null | undefined): GlobalSaleConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_GLOBAL_SALE };
  const title = typeof raw.title === 'string' && raw.title.trim()
    ? raw.title.trim().slice(0, 64)
    : DEFAULT_GLOBAL_SALE.title;
  let endsAt: string | null = null;
  if (typeof raw.endsAt === 'string' && raw.endsAt.trim()) {
    const parsed = Date.parse(raw.endsAt);
    if (Number.isFinite(parsed)) endsAt = new Date(parsed).toISOString();
  }
  return {
    enabled: Boolean(raw.enabled),
    title,
    percent: sanitizePercent(raw.percent ?? 0),
    endsAt,
    applyToSkins: raw.applyToSkins !== false,
    applyToDrops: raw.applyToDrops !== false,
    applyToProducts: raw.applyToProducts !== false,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
  };
}

export function loadGlobalSale(): GlobalSaleConfig {
  try {
    const raw = localStorage.getItem(GLOBAL_SALE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GLOBAL_SALE };
    return normalizeSaleConfig(JSON.parse(raw) as Partial<GlobalSaleConfig>);
  } catch {
    return { ...DEFAULT_GLOBAL_SALE };
  }
}

export function saveGlobalSaleLocal(config: Partial<GlobalSaleConfig>): GlobalSaleConfig {
  const normalized = normalizeSaleConfig({
    ...loadGlobalSale(),
    ...config,
    updatedAt: new Date().toISOString()
  });
  try {
    localStorage.setItem(GLOBAL_SALE_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SALE_CHANGED_EVENT, { detail: normalized }));
  }
  return normalized;
}

export async function fetchGlobalSale(): Promise<GlobalSaleConfig> {
  if (!configured) return loadGlobalSale();
  try {
    const { data, error } = await supabase.rpc('get_global_sale');
    if (error || !data) return loadGlobalSale();
    const row = data as Partial<GlobalSaleConfig>;
    return saveGlobalSaleLocal(row);
  } catch {
    return loadGlobalSale();
  }
}

export async function saveGlobalSale(config: Partial<GlobalSaleConfig>): Promise<GlobalSaleConfig> {
  const next = saveGlobalSaleLocal(config);
  if (configured) {
    const { error } = await supabase.rpc('admin_set_global_sale', {
      p_enabled: next.enabled,
      p_title: next.title,
      p_percent: next.percent,
      p_ends_at: next.endsAt,
      p_apply_skins: next.applyToSkins,
      p_apply_drops: next.applyToDrops,
      p_apply_products: next.applyToProducts
    });
    if (error && !/function|schema|does not exist/i.test(error.message)) {
      throw new Error(error.message);
    }
  }
  return next;
}

export function isSaleActive(sale: GlobalSaleConfig = loadGlobalSale(), nowMs = Date.now()): boolean {
  if (!sale.enabled || sale.percent <= 0) return false;
  if (sale.endsAt) {
    const end = Date.parse(sale.endsAt);
    if (Number.isFinite(end) && end <= nowMs) return false;
  }
  return true;
}

export function getSalePercentForScope(
  scope: SaleScope,
  sale: GlobalSaleConfig = loadGlobalSale(),
  nowMs = Date.now()
): number {
  if (!isSaleActive(sale, nowMs)) return 0;
  if (scope === 'skins' && !sale.applyToSkins) return 0;
  if (scope === 'drops' && !sale.applyToDrops) return 0;
  if (scope === 'products' && !sale.applyToProducts) return 0;
  return sanitizePercent(sale.percent);
}

/** Combine an item's built-in discount with the active global sale (takes highest, never > 90%). */
export function getEffectiveDiscountPercent(
  itemDiscountPercent: number,
  scope: SaleScope,
  sale: GlobalSaleConfig = loadGlobalSale(),
  nowMs = Date.now()
): number {
  const itemPct = sanitizePercent(itemDiscountPercent);
  const globalPct = getSalePercentForScope(scope, sale, nowMs);
  return Math.min(MAX_SALE_PERCENT, Math.max(itemPct, globalPct));
}

/** Exact integer discounted price (never drops below 1 when base > 0). */
export function applySalePrice(
  basePrice: number,
  scope: SaleScope,
  sale: GlobalSaleConfig = loadGlobalSale(),
  nowMs = Date.now()
): number {
  const safeBase = Math.max(0, Math.trunc(basePrice));
  const pct = getSalePercentForScope(scope, sale, nowMs);
  if (safeBase === 0 || pct === 0) return safeBase;
  return Math.max(1, Math.floor((safeBase * (100 - pct)) / 100));
}

export function getRemainingSaleMs(sale: GlobalSaleConfig = loadGlobalSale(), nowMs = Date.now()): number | null {
  if (!sale.endsAt) return null;
  const end = Date.parse(sale.endsAt);
  if (!Number.isFinite(end)) return null;
  return Math.max(0, end - nowMs);
}

export function formatSaleCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return days > 0 ? `${days}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}
