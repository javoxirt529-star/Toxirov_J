import { supabase, configured } from './supabase';
import {
  loadDemoState,
  mutateDemo,
  pushDemoLedger,
  type DemoDropHistoryItem,
  type DemoDropInventoryItem
} from './demoStore';
import { applySalePrice } from './saleConfig';

export type DropRarity = 'D' | 'C' | 'B' | 'A' | 'S' | 'SS';
export type DropRewardType =
  | 'skin'
  | 'core'
  | 'xp'
  | 'coins'
  | 'yadro'
  | 'effect'
  | 'item'
  | 'collectible';

export interface RarityMeta {
  code: DropRarity;
  label: string;
  labelUz: string;
  color: string;
  glow: string;
  bgTint: string;
  border: string;
  intensity: number; // 1 (D) .. 6 (SS)
}

export const DROP_RARITY_ORDER: DropRarity[] = ['D', 'C', 'B', 'A', 'S', 'SS'];

export const DROP_RARITIES: Record<DropRarity, RarityMeta> = {
  D: {
    code: 'D',
    label: 'Common',
    labelUz: 'Oddiy',
    color: '#9CA3AF',
    glow: 'rgba(156,163,175,0.45)',
    bgTint: 'rgba(156,163,175,0.08)',
    border: 'rgba(156,163,175,0.28)',
    intensity: 1
  },
  C: {
    code: 'C',
    label: 'Uncommon',
    labelUz: 'Kam uchraydigan',
    color: '#34D399',
    glow: 'rgba(52,211,153,0.55)',
    bgTint: 'rgba(52,211,153,0.09)',
    border: 'rgba(52,211,153,0.34)',
    intensity: 2
  },
  B: {
    code: 'B',
    label: 'Rare',
    labelUz: 'Noyob',
    color: '#38BDF8',
    glow: 'rgba(56,189,248,0.65)',
    bgTint: 'rgba(56,189,248,0.1)',
    border: 'rgba(56,189,248,0.4)',
    intensity: 3
  },
  A: {
    code: 'A',
    label: 'Epic',
    labelUz: 'Epik',
    color: '#C084FC',
    glow: 'rgba(192,132,252,0.8)',
    bgTint: 'rgba(192,132,252,0.12)',
    border: 'rgba(192,132,252,0.52)',
    intensity: 4
  },
  S: {
    code: 'S',
    label: 'Legendary',
    labelUz: 'Afsonaviy',
    color: '#FBBF24',
    glow: 'rgba(251,191,36,0.9)',
    bgTint: 'rgba(251,191,36,0.14)',
    border: 'rgba(251,191,36,0.68)',
    intensity: 5
  },
  SS: {
    code: 'SS',
    label: 'Mythic',
    labelUz: 'Mifik',
    color: '#F43F5E',
    glow: 'rgba(244,63,94,0.95)',
    bgTint: 'rgba(244,63,94,0.16)',
    border: 'rgba(244,63,94,0.78)',
    intensity: 6
  }
};

export const REWARD_TYPE_LABELS: Record<DropRewardType, string> = {
  skin: 'Skin',
  core: 'Yadro',
  xp: 'XP',
  coins: 'Tanga',
  yadro: 'YADRO',
  effect: 'Effekt',
  item: 'Buyum',
  collectible: 'Kolleksiya'
};

export interface DropReward {
  id: number;
  drop_id: string;
  rarity: DropRarity;
  reward_type: DropRewardType;
  name: string;
  description: string;
  image_url?: string | null;
  amount: number;
  shop_item_id?: number | null;
  weight: number;
  is_limited: boolean;
  active: boolean;
}

export interface DropConfig {
  id: string;
  slug: string;
  name: string;
  description: string;
  image_key: 'common' | 'elite' | 'mythic' | string;
  image_url?: string | null;
  cost_yadro: number | null;
  cost_coins: number | null;
  rarity_weights: Record<DropRarity, number>;
  is_event: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  active: boolean;
  sort_order: number;
  rewards: DropReward[];
}

export interface DropOpenResult {
  ok: boolean;
  idempotent_replay?: boolean;
  history_id: number;
  drop_id: string;
  reward_id: number;
  rarity: DropRarity;
  reward_type: DropRewardType;
  reward_name: string;
  reward_description?: string;
  reward_amount: number;
  shop_item_id?: number | null;
  is_limited?: boolean;
  cost_currency: 'yadro' | 'coins' | 'free_event';
  cost_amount: number;
  balance?: number;
  coins_balance?: number;
  rng_proof?: {
    algorithm: string;
    total_weight?: number;
    commitment?: string;
  };
}

export interface MyDropData {
  coins_balance: number;
  vip_until: string | null;
  history: DemoDropHistoryItem[];
  inventory: DemoDropInventoryItem[];
}

/**
 * Computes exact, transparent percentage odds per rarity tier.
 * Only tiers with weight > 0 and (when rewards provided) at least one active reward count.
 */
export function computeRarityOdds(
  weights: Partial<Record<DropRarity, number>>,
  rewards?: DropReward[]
): Record<DropRarity, number> {
  const populated = new Set<DropRarity>();
  if (rewards && rewards.length > 0) {
    for (const r of rewards) {
      if (r.active !== false) populated.add(r.rarity);
    }
  } else {
    for (const tier of DROP_RARITY_ORDER) populated.add(tier);
  }

  let total = 0;
  for (const tier of DROP_RARITY_ORDER) {
    const w = Number(weights[tier] ?? 0);
    if (w > 0 && populated.has(tier)) total += w;
  }

  const out: Record<DropRarity, number> = { D: 0, C: 0, B: 0, A: 0, S: 0, SS: 0 };
  if (total <= 0) return out;

  for (const tier of DROP_RARITY_ORDER) {
    const w = Number(weights[tier] ?? 0);
    if (w > 0 && populated.has(tier)) {
      out[tier] = Math.round((w / total) * 10000) / 100; // 2 decimal precision
    }
  }
  return out;
}

/** Secure browser CSPRNG float in [0, 1) strictly for Demo Mode preview (live rolls run on Postgres). */
function demoSecureUnitFloat(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 0x100000000;
  }
  return Math.random();
}

/** Pure deterministic-capable drop picker used by unit tests & Demo Mode. */
export function pickDropReward(
  config: DropConfig,
  unitRollRarity: number,
  unitRollReward: number
): DropReward | null {
  const activeRewards = config.rewards.filter((r) => r.active !== false);
  const availTiers = DROP_RARITY_ORDER.filter(
    (tier) =>
      Number(config.rarity_weights[tier] ?? 0) > 0 &&
      activeRewards.some((r) => r.rarity === tier)
  );
  if (availTiers.length === 0) return null;

  const totalW = availTiers.reduce((acc, tier) => acc + Number(config.rarity_weights[tier] ?? 0), 0);
  const rRoll = Math.min(0.999999, Math.max(0, unitRollRarity)) * totalW;
  let acc = 0;
  let chosenTier: DropRarity = availTiers[availTiers.length - 1];
  for (const tier of availTiers) {
    acc += Number(config.rarity_weights[tier] ?? 0);
    if (rRoll < acc) {
      chosenTier = tier;
      break;
    }
  }

  const pool = activeRewards.filter((r) => r.rarity === chosenTier);
  if (pool.length === 0) return activeRewards[0] ?? null;
  const totalRw = pool.reduce((sum, r) => sum + Math.max(1, r.weight), 0);
  const rwRoll = Math.min(0.999999, Math.max(0, unitRollReward)) * totalRw;
  let rwAcc = 0;
  for (const reward of pool) {
    rwAcc += Math.max(1, reward.weight);
    if (rwRoll < rwAcc) return reward;
  }
  return pool[pool.length - 1];
}

export const DEFAULT_DROP_CONFIGS: DropConfig[] = [
  {
    id: 'chest_common',
    slug: 'oddiy-sanduq',
    name: 'Oddiy Sanduq',
    description: 'Tangalar, XP, kichik Yadro va A-darajagacha bo‘lgan buyumlar uchun kundalik sanduq.',
    image_key: 'common',
    cost_yadro: 50,
    cost_coins: 500,
    rarity_weights: { D: 48, C: 30, B: 14, A: 6, S: 1.8, SS: 0.2 },
    is_event: false,
    active: true,
    sort_order: 1,
    rewards: [
      { id: 101, drop_id: 'chest_common', rarity: 'D', reward_type: 'coins', name: '150 Tanga', description: 'Kundalik mashg‘ulot tangalari.', amount: 150, weight: 120, is_limited: false, active: true },
      { id: 102, drop_id: 'chest_common', rarity: 'D', reward_type: 'xp', name: '80 XP', description: 'Tezkor tajriba bonusi.', amount: 80, weight: 100, is_limited: false, active: true },
      { id: 103, drop_id: 'chest_common', rarity: 'C', reward_type: 'coins', name: '350 Tanga', description: 'Kengaytirilgan tanga mukofoti.', amount: 350, weight: 100, is_limited: false, active: true },
      { id: 104, drop_id: 'chest_common', rarity: 'C', reward_type: 'yadro', name: '8 YADRO', description: 'Kichik YADRO qutisi.', amount: 8, weight: 90, is_limited: false, active: true },
      { id: 105, drop_id: 'chest_common', rarity: 'B', reward_type: 'yadro', name: '18 YADRO', description: 'Noyob YADRO zaxirasi.', amount: 18, weight: 80, is_limited: false, active: true },
      { id: 106, drop_id: 'chest_common', rarity: 'B', reward_type: 'core', name: 'Bronza Yadro', description: 'Boshlang‘ich kolleksiya yadrosi.', amount: 1, weight: 60, is_limited: false, active: true },
      { id: 107, drop_id: 'chest_common', rarity: 'A', reward_type: 'effect', name: 'Olov Uchquni Effekti', description: 'Epik profil uchqun effekti.', amount: 1, weight: 70, is_limited: false, active: true },
      { id: 108, drop_id: 'chest_common', rarity: 'A', reward_type: 'yadro', name: '35 YADRO', description: 'Epik YADRO mukofoti.', amount: 35, weight: 60, is_limited: false, active: true },
      { id: 109, drop_id: 'chest_common', rarity: 'S', reward_type: 'collectible', name: 'Oltin Qilich Nishoni', description: 'Afsonaviy kolleksiya belgisi.', amount: 1, weight: 50, is_limited: true, active: true },
      { id: 110, drop_id: 'chest_common', rarity: 'SS', reward_type: 'core', name: 'Primordial Mythic Yadro', description: 'Eng kam uchraydigan afsonaviy yadro!', amount: 1, weight: 20, is_limited: true, active: true }
    ]
  },
  {
    id: 'chest_elite',
    slug: 'elita-sanduq',
    name: 'Elita Sanduq',
    description: 'Kuchaytirilgan ehtimollik: B–S darajali skinlar, yadrolar va maxsus effektlar.',
    image_key: 'elite',
    cost_yadro: 150,
    cost_coins: null,
    rarity_weights: { D: 20, C: 28, B: 26, A: 16, S: 8, SS: 2 },
    is_event: false,
    active: true,
    sort_order: 2,
    rewards: [
      { id: 201, drop_id: 'chest_elite', rarity: 'D', reward_type: 'coins', name: '300 Tanga', description: 'Elita tanga qoldig‘i.', amount: 300, weight: 100, is_limited: false, active: true },
      { id: 202, drop_id: 'chest_elite', rarity: 'C', reward_type: 'yadro', name: '15 YADRO', description: 'Elita YADRO bonusi.', amount: 15, weight: 100, is_limited: false, active: true },
      { id: 203, drop_id: 'chest_elite', rarity: 'C', reward_type: 'xp', name: '220 XP', description: 'Kuchli XP zaryadi.', amount: 220, weight: 80, is_limited: false, active: true },
      { id: 204, drop_id: 'chest_elite', rarity: 'B', reward_type: 'yadro', name: '30 YADRO', description: 'Sifatli YADRO to‘plami.', amount: 30, weight: 90, is_limited: false, active: true },
      { id: 205, drop_id: 'chest_elite', rarity: 'B', reward_type: 'core', name: 'Kobalt Yadro', description: 'Elektr energiyali kolleksiya yadrosi.', amount: 1, weight: 70, is_limited: false, active: true },
      { id: 206, drop_id: 'chest_elite', rarity: 'A', reward_type: 'effect', name: 'Plazma To‘lqini Effekti', description: 'Kuchli anime chaqmoq effekti.', amount: 1, weight: 80, is_limited: false, active: true },
      { id: 207, drop_id: 'chest_elite', rarity: 'A', reward_type: 'yadro', name: '65 YADRO', description: 'Katta YADRO yutug‘i.', amount: 65, weight: 70, is_limited: false, active: true },
      { id: 208, drop_id: 'chest_elite', rarity: 'S', reward_type: 'item', name: 'Afsonaviy Zirh Fragmenti', description: 'S-darajali noyob inventar buyumi.', amount: 1, weight: 60, is_limited: true, active: true },
      { id: 209, drop_id: 'chest_elite', rarity: 'S', reward_type: 'yadro', name: '120 YADRO', description: 'Afsonaviy YADRO xazinasi!', amount: 120, weight: 40, is_limited: false, active: true },
      { id: 210, drop_id: 'chest_elite', rarity: 'SS', reward_type: 'collectible', name: 'Titan Soya Relikiyasi', description: 'SS Mythic cheklangan kolleksiya!', amount: 1, weight: 30, is_limited: true, active: true }
    ]
  },
  {
    id: 'chest_mythic_event',
    slug: 'afsonaviy-event',
    name: 'Afsonaviy Event Sanduq',
    description: 'Cheklangan vaqtli tadbir sandug‘i! S va SS Mythic kolleksiya mukofotlarining eng yuqori imkoniyati.',
    image_key: 'mythic',
    cost_yadro: 320,
    cost_coins: null,
    rarity_weights: { D: 0, C: 18, B: 30, A: 28, S: 18, SS: 6 },
    is_event: true,
    ends_at: new Date(Date.now() + 30 * 86400000).toISOString(),
    active: true,
    sort_order: 3,
    rewards: [
      { id: 301, drop_id: 'chest_mythic_event', rarity: 'C', reward_type: 'coins', name: '750 Tanga', description: 'Event tanga paketi.', amount: 750, weight: 100, is_limited: false, active: true },
      { id: 302, drop_id: 'chest_mythic_event', rarity: 'B', reward_type: 'yadro', name: '45 YADRO', description: 'Event YADRO zaxirasi.', amount: 45, weight: 100, is_limited: false, active: true },
      { id: 303, drop_id: 'chest_mythic_event', rarity: 'B', reward_type: 'xp', name: '450 XP', description: 'Tezlashtirilgan event tajribasi.', amount: 450, weight: 70, is_limited: false, active: true },
      { id: 304, drop_id: 'chest_mythic_event', rarity: 'A', reward_type: 'core', name: 'Qizil Chaqqon Yadro', description: 'Cheklangan event yadrosi.', amount: 1, weight: 85, is_limited: true, active: true },
      { id: 305, drop_id: 'chest_mythic_event', rarity: 'A', reward_type: 'effect', name: 'Astral Olov Halqasi', description: 'Epik anime energiya halqasi.', amount: 1, weight: 75, is_limited: true, active: true },
      { id: 306, drop_id: 'chest_mythic_event', rarity: 'S', reward_type: 'collectible', name: 'Imperator Toji', description: 'S-darajali cheklangan event nishoni.', amount: 1, weight: 65, is_limited: true, active: true },
      { id: 307, drop_id: 'chest_mythic_event', rarity: 'S', reward_type: 'yadro', name: '200 YADRO', description: 'Event jackpot YADRO!', amount: 200, weight: 45, is_limited: false, active: true },
      { id: 308, drop_id: 'chest_mythic_event', rarity: 'SS', reward_type: 'collectible', name: 'Mythic Feniks Yadrosi', description: 'Eng noyob SS cheklangan relikiya!', amount: 1, weight: 35, is_limited: true, active: true },
      { id: 309, drop_id: 'chest_mythic_event', rarity: 'SS', reward_type: 'yadro', name: '450 YADRO', description: 'SS Mythic super xazina!', amount: 450, weight: 20, is_limited: true, active: true }
    ]
  }
];

function getDemoDrops(): DropConfig[] {
  const saved = loadDemoState().demoDrops;
  return saved && saved.length > 0 ? saved : DEFAULT_DROP_CONFIGS;
}

export async function fetchDropCatalog(): Promise<DropConfig[]> {
  if (!configured) {
    return getDemoDrops().filter((d) => d.active);
  }
  const { data, error } = await supabase.rpc('get_drop_catalog');
  if (error) {
    // Graceful preview fallback if phase27 SQL is not applied yet
    return DEFAULT_DROP_CONFIGS;
  }
  return Array.isArray(data) ? (data as DropConfig[]) : [];
}

export async function fetchMyDropData(): Promise<MyDropData> {
  if (!configured) {
    const s = loadDemoState();
    return {
      coins_balance: s.coinsBalance ?? 0,
      vip_until: s.vipUntil ?? null,
      history: s.dropHistory ?? [],
      inventory: s.dropInventory ?? []
    };
  }
  const { data, error } = await supabase.rpc('get_my_drop_data');
  if (error || !data) {
    return { coins_balance: 0, vip_until: null, history: [], inventory: [] };
  }
  return data as MyDropData;
}

export function generateIdempotencyKey(prefix = 'op'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function openDrop(
  dropId: string,
  payWith: 'yadro' | 'coins',
  idempotencyKey?: string
): Promise<DropOpenResult> {
  const key = idempotencyKey || generateIdempotencyKey('drop');

  if (!configured) {
    const drops = getDemoDrops();
    const cfg = drops.find((d) => d.id === dropId && d.active);
    if (!cfg) throw new Error('Sanduq topilmadi');
    const picked = pickDropReward(cfg, demoSecureUnitFloat(), demoSecureUnitFloat());
    if (!picked) throw new Error('Sanduq ichida mukofotlar yo‘q');

    let result: DropOpenResult | null = null;
    mutateDemo((s) => {
      if (!s.dropHistory) s.dropHistory = [];
      if (!s.dropInventory) s.dropInventory = [];

      const existing = s.dropHistory.find((h) => h.idempotency_key === key);
      if (existing) {
        result = {
          ok: true,
          idempotent_replay: true,
          history_id: existing.id,
          drop_id: existing.drop_id,
          reward_id: existing.reward_id ?? 0,
          rarity: existing.rarity,
          reward_type: existing.reward_type,
          reward_name: existing.reward_name,
          reward_amount: existing.reward_amount,
          cost_currency: existing.cost_currency,
          cost_amount: existing.cost_amount,
          balance: s.balance,
          coins_balance: s.coinsBalance ?? 0
        };
        return;
      }

      let cost = 0;
      if (payWith === 'coins') {
        if (!cfg.cost_coins || cfg.cost_coins <= 0) throw new Error('Bu sanduqni tangaga ochib bo‘lmaydi');
        cost = applySalePrice(cfg.cost_coins, 'drops');
        if ((s.coinsBalance ?? 0) < cost) throw new Error('Tanga yetarli emas');
        s.coinsBalance = (s.coinsBalance ?? 0) - cost;
      } else {
        if (!cfg.cost_yadro || cfg.cost_yadro <= 0) throw new Error('Bu sanduqni YADROga ochib bo‘lmaydi');
        cost = applySalePrice(cfg.cost_yadro, 'drops');
        if (s.balance < cost) throw new Error('YADRO yetarli emas');
        pushDemoLedger(s, -cost, 'drop_open', cfg.id);
      }

      // Grant reward
      if (picked.reward_type === 'yadro' && picked.amount > 0) {
        pushDemoLedger(s, picked.amount, 'drop_reward', `drop:${cfg.id}`);
      } else if (picked.reward_type === 'coins' && picked.amount > 0) {
        s.coinsBalance = (s.coinsBalance ?? 0) + picked.amount;
      } else if (picked.reward_type === 'xp' && picked.amount > 0) {
        s.profile.xp += picked.amount;
      } else if (picked.reward_type === 'skin' && picked.shop_item_id) {
        if (!s.ownedItems.includes(picked.shop_item_id)) {
          s.ownedItems.push(picked.shop_item_id);
        }
      }

      if (['core', 'effect', 'item', 'collectible'].includes(picked.reward_type)) {
        const itemKey = `drop_rw_${picked.id}`;
        const existingInv = s.dropInventory.find((i) => i.item_key === itemKey);
        if (existingInv) {
          existingInv.quantity += Math.max(1, picked.amount);
        } else {
          s.dropInventory.unshift({
            id: Date.now(),
            item_key: itemKey,
            rarity: picked.rarity,
            reward_type: picked.reward_type,
            name: picked.name,
            description: picked.description,
            quantity: Math.max(1, picked.amount),
            acquired_at: new Date().toISOString()
          });
        }
      }

      const histId = Date.now();
      s.dropHistory.unshift({
        id: histId,
        drop_id: cfg.id,
        reward_id: picked.id,
        rarity: picked.rarity,
        reward_type: picked.reward_type,
        reward_name: picked.name,
        reward_amount: picked.amount,
        cost_currency: payWith,
        cost_amount: cost,
        idempotency_key: key,
        created_at: new Date().toISOString()
      });
      if (s.dropHistory.length > 50) s.dropHistory.length = 50;

      result = {
        ok: true,
        idempotent_replay: false,
        history_id: histId,
        drop_id: cfg.id,
        reward_id: picked.id,
        rarity: picked.rarity,
        reward_type: picked.reward_type,
        reward_name: picked.name,
        reward_description: picked.description,
        reward_amount: picked.amount,
        shop_item_id: picked.shop_item_id,
        is_limited: picked.is_limited,
        cost_currency: payWith,
        cost_amount: cost,
        balance: s.balance,
        coins_balance: s.coinsBalance ?? 0,
        rng_proof: { algorithm: 'demo-csprng-preview' }
      };
    });

    if (!result) throw new Error('Sanduq ochishda xatolik');
    return result;
  }

  const { data, error } = await supabase.rpc('open_drop', {
    p_drop_id: dropId,
    p_pay_with: payWith,
    p_idempotency_key: key
  });
  if (error) throw new Error(error.message);
  return data as DropOpenResult;
}

export function getRealmDropChest(realmId: number): DropConfig {
  const drops = getDemoDrops();
  const targetId =
    realmId >= 8 ? 'chest_mythic_event' : realmId >= 4 ? 'chest_elite' : 'chest_common';
  return drops.find((d) => d.id === targetId) ?? drops[0] ?? DEFAULT_DROP_CONFIGS[0];
}

export function isDemoRealmDropClaimed(realmId: number): boolean {
  const s = loadDemoState();
  return Boolean(s.claimedRealmDrops?.includes(realmId));
}

/**
 * Awards 1 FREE chest when a player defeats a realm/map final boss (strictly once per realm).
 * Uses idempotency key `realm_clear_<realmId>` on both Demo Mode and Supabase RPC.
 */
export async function claimFreeRealmDrop(realmId: number): Promise<DropOpenResult> {
  const key = `realm_clear_${realmId}`;

  if (!configured) {
    const chest = getRealmDropChest(realmId);
    const picked = pickDropReward(chest, demoSecureUnitFloat(), demoSecureUnitFloat());
    if (!picked) throw new Error('Sanduq ichida mukofotlar yo‘q');

    let result: DropOpenResult | null = null;
    mutateDemo((s) => {
      if (!s.dropHistory) s.dropHistory = [];
      if (!s.dropInventory) s.dropInventory = [];
      if (!s.claimedRealmDrops) s.claimedRealmDrops = [];

      const existing = s.dropHistory.find((h) => h.idempotency_key === key);
      if (existing || s.claimedRealmDrops.includes(realmId)) {
        result = {
          ok: true,
          idempotent_replay: true,
          history_id: existing?.id ?? Date.now(),
          drop_id: existing?.drop_id ?? chest.id,
          reward_id: existing?.reward_id ?? 0,
          rarity: existing?.rarity ?? 'D',
          reward_type: existing?.reward_type ?? 'coins',
          reward_name: existing?.reward_name ?? 'Allaqachon olingan',
          reward_amount: existing?.reward_amount ?? 0,
          cost_currency: 'free_event',
          cost_amount: 0,
          balance: s.balance,
          coins_balance: s.coinsBalance ?? 0
        };
        return;
      }

      if (picked.reward_type === 'yadro' && picked.amount > 0) {
        pushDemoLedger(s, picked.amount, 'drop_reward', key);
      } else if (picked.reward_type === 'coins' && picked.amount > 0) {
        s.coinsBalance = (s.coinsBalance ?? 0) + picked.amount;
      } else if (picked.reward_type === 'xp' && picked.amount > 0) {
        s.profile.xp += picked.amount;
      } else if (picked.reward_type === 'skin' && picked.shop_item_id) {
        if (!s.ownedItems.includes(picked.shop_item_id)) {
          s.ownedItems.push(picked.shop_item_id);
        }
      }

      if (['core', 'effect', 'item', 'collectible'].includes(picked.reward_type)) {
        const itemKey = `drop_rw_${picked.id}`;
        const existingInv = s.dropInventory.find((i) => i.item_key === itemKey);
        if (existingInv) {
          existingInv.quantity += Math.max(1, picked.amount);
        } else {
          s.dropInventory.unshift({
            id: Date.now(),
            item_key: itemKey,
            rarity: picked.rarity,
            reward_type: picked.reward_type,
            name: picked.name,
            description: picked.description,
            quantity: Math.max(1, picked.amount),
            acquired_at: new Date().toISOString()
          });
        }
      }

      const histId = Date.now();
      s.claimedRealmDrops.push(realmId);
      s.dropHistory.unshift({
        id: histId,
        drop_id: chest.id,
        reward_id: picked.id,
        rarity: picked.rarity,
        reward_type: picked.reward_type,
        reward_name: picked.name,
        reward_amount: picked.amount,
        cost_currency: 'free_event',
        cost_amount: 0,
        idempotency_key: key,
        created_at: new Date().toISOString()
      });
      if (s.dropHistory.length > 50) s.dropHistory.length = 50;

      result = {
        ok: true,
        idempotent_replay: false,
        history_id: histId,
        drop_id: chest.id,
        reward_id: picked.id,
        rarity: picked.rarity,
        reward_type: picked.reward_type,
        reward_name: picked.name,
        reward_description: picked.description,
        reward_amount: picked.amount,
        shop_item_id: picked.shop_item_id,
        is_limited: picked.is_limited,
        cost_currency: 'free_event',
        cost_amount: 0,
        balance: s.balance,
        coins_balance: s.coinsBalance ?? 0,
        rng_proof: { algorithm: 'demo-realm-clear-csprng' }
      };
    });

    if (!result) throw new Error('Xarita sandug‘ini ochib bo‘lmadi');
    return result;
  }

  const { data, error } = await supabase.rpc('claim_realm_drop', { p_realm_id: realmId });
  if (error) throw new Error(error.message);
  return data as DropOpenResult;
}

