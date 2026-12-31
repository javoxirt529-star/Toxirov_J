import { supabase, configured } from './supabase';
import { getDemoSkins, type SkinConfig } from './shop';
import { loadDemoState, mutateDemo, pushDemoLedger } from './demoStore';

export interface AdminUser {
  id: string;
  username: string;
  full_name: string;
  xp: number;
  pushups: number;
  banned: boolean;
  is_admin: boolean;
  anomaly_flags: number;
}

export interface DashboardStats {
  total_users: number;
  active_today: number;
  total_reps: number;
  flagged: AdminUser[];
}

export interface AdminLogEntry {
  id: number;
  action: string;
  details: string | null;
  created_at: string;
}

export interface AdminSkinItem {
  id: number;
  name: string;
  rarity: string;
  price: number;
  active: boolean;
  available_until: string | null;
  config: SkinConfig;
  description: string;
}

export async function adminDashboard(): Promise<DashboardStats> {
  if (!configured) {
    const s = loadDemoState();
    return {
      total_users: 1284,
      active_today: 186,
      total_reps: 84920 + s.profile.pushups,
      flagged: []
    };
  }
  const { data, error } = await supabase.rpc('admin_dashboard');
  if (error) throw new Error(error.message);
  return data as DashboardStats;
}

const DEMO_DELETED_USERS_KEY = 'pl_demo_deleted_users_v1';

function loadDeletedDemoUserIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DEMO_DELETED_USERS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveDeletedDemoUserIds(ids: Set<string>): void {
  try {
    localStorage.setItem(DEMO_DELETED_USERS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}

export async function adminListUsers(q: string, page: number): Promise<{ users: AdminUser[]; total: number }> {
  if (!configured) {
    const s = loadDemoState();
    const deleted = loadDeletedDemoUserIds();
    const extraUsers: AdminUser[] = [
      { id: 'demo-2', username: 'bekzod_fit', full_name: 'Bekzod Alimov', xp: 4820, pushups: 690, banned: false, is_admin: false, anomaly_flags: 0 },
      { id: 'demo-3', username: 'temur_apex', full_name: 'Temur Qodirov', xp: 3410, pushups: 480, banned: false, is_admin: false, anomaly_flags: 0 }
    ];
    const list: AdminUser[] = [
      { id: s.profile.id, username: s.profile.username, full_name: s.profile.full_name, xp: s.profile.xp, pushups: s.profile.pushups, banned: s.profile.banned, is_admin: s.profile.is_admin, anomaly_flags: 0 },
      ...extraUsers
    ]
      .filter((u) => !deleted.has(u.id))
      .filter((u) => !q.trim() || u.username.includes(q.toLowerCase()) || u.full_name.toLowerCase().includes(q.toLowerCase()));
    return { users: list, total: list.length + page * 0 };
  }
  const { data, error } = await supabase.rpc('admin_list_users', { p_q: q, p_page: page });
  if (error) throw new Error(error.message);
  return data as { users: AdminUser[]; total: number };
}

export async function adminUpdateUser(payload: {
  id: string;
  xp: number;
  pushups: number;
  full_name: string;
  username: string;
}): Promise<void> {
  if (!configured) {
    mutateDemo((s) => {
      if (s.profile.id === payload.id) {
        s.profile.xp = payload.xp;
        s.profile.pushups = payload.pushups;
        s.profile.full_name = payload.full_name;
        s.profile.username = payload.username;
      }
    });
    return;
  }
  const { error } = await supabase.rpc('admin_update_user', {
    p_id: payload.id,
    p_xp: payload.xp,
    p_pushups: payload.pushups,
    p_full_name: payload.full_name,
    p_username: payload.username
  });
  if (error) throw new Error(error.message);
}

export async function adminBan(id: string, banned: boolean): Promise<void> {
  if (!configured) {
    mutateDemo((s) => {
      if (s.profile.id === id) s.profile.banned = banned;
    });
    return;
  }
  const { error } = await supabase.rpc('admin_ban', { p_id: id, p_banned: banned });
  if (error) throw new Error(error.message);
}

export async function adminDeleteUser(id: string): Promise<void> {
  if (!configured) {
    const s = loadDemoState();
    if (s.profile.id === id) {
      throw new Error('O‘z akkauntingizni o‘chirib bo‘lmaydi');
    }
    const deleted = loadDeletedDemoUserIds();
    deleted.add(id);
    saveDeletedDemoUserIds(deleted);
    // Also clean from saved demo accounts map if present
    try {
      const raw = localStorage.getItem('pl_demo_accounts_v1');
      if (raw) {
        const accounts = JSON.parse(raw) as Record<string, { profile?: { id?: string; email?: string | null } }>;
        let changed = false;
        for (const [email, acct] of Object.entries(accounts)) {
          if (acct?.profile?.id === id && email.toLowerCase() !== 'javoxirt524@gmail.com') {
            delete accounts[email];
            changed = true;
          }
        }
        if (changed) localStorage.setItem('pl_demo_accounts_v1', JSON.stringify(accounts));
      }
    } catch {
      // ignore storage errors
    }
    return;
  }
  const { error } = await supabase.rpc('admin_delete_user', { p_target_user_id: id });
  if (error) throw new Error(error.message);
}

export async function adminResetProgress(id: string): Promise<void> {
  if (!configured) {
    mutateDemo((s) => {
      if (s.profile.id === id) {
        s.profile.xp = 0;
        s.profile.pushups = 0;
        s.profile.completed = [];
      }
    });
    return;
  }
  const { error } = await supabase.rpc('admin_reset_progress', { p_id: id });
  if (error) throw new Error(error.message);
}

export async function adminAdjustCurrency(
  userId: string,
  mode: 'add' | 'subtract' | 'set',
  amount: number,
  note: string
): Promise<number> {
  if (!configured) {
    let nextBal = 0;
    mutateDemo((s) => {
      if (mode === 'add') pushDemoLedger(s, amount, 'admin_adjust', note);
      else if (mode === 'subtract') pushDemoLedger(s, -amount, 'admin_adjust', note);
      else {
        const delta = amount - s.balance;
        pushDemoLedger(s, delta, 'admin_adjust', note);
      }
      nextBal = s.balance;
    });
    return nextBal;
  }
  const { data, error } = await supabase.rpc('admin_adjust_currency', {
    p_user_id: userId,
    p_mode: mode,
    p_amount: amount,
    p_note: note
  });
  if (error) throw new Error(error.message);
  if (data && typeof data === 'object' && 'balance' in data) {
    return Number((data as { balance: number }).balance ?? 0);
  }
  return Number(data ?? 0);
}

export async function adminGrantItem(userId: string, itemId: number): Promise<void> {
  if (!configured) {
    mutateDemo((s) => {
      if (!s.ownedItems.includes(itemId)) s.ownedItems.push(itemId);
    });
    return;
  }
  const { error } = await supabase.rpc('admin_grant_item', { p_user_id: userId, p_item_id: itemId });
  if (error) throw new Error(error.message);
}

export async function adminRevokeItem(userId: string, itemId: number): Promise<void> {
  if (!configured) {
    mutateDemo((s) => {
      s.ownedItems = s.ownedItems.filter((id) => id !== itemId);
    });
    return;
  }
  const { error } = await supabase.rpc('admin_revoke_item', { p_user_id: userId, p_item_id: itemId });
  if (error) throw new Error(error.message);
}

export async function fetchAdminLog(): Promise<AdminLogEntry[]> {
  if (!configured) {
    return [
      { id: 1, action: 'upsert_item', details: 'OLOV QUSHI', created_at: new Date().toISOString() },
      { id: 2, action: 'adjust_currency', details: '+200 YADRO', created_at: new Date(Date.now() - 3600000).toISOString() }
    ];
  }
  const { data } = await supabase
    .from('admin_log')
    .select('id, action, details, created_at')
    .order('created_at', { ascending: false })
    .limit(50);
  return (data as AdminLogEntry[] | null) ?? [];
}

export async function adminFetchSkins(): Promise<AdminSkinItem[]> {
  if (!configured) {
    const { getAllDemoSkinsIncludingInactive } = await import('./shop');
    return getAllDemoSkinsIncludingInactive().map((s) => ({
      id: s.id,
      name: s.name,
      rarity: s.rarity,
      price: s.price,
      active: s.active ?? true,
      available_until: s.available_until ?? null,
      config: s.config,
      description: s.description
    }));
  }
  const { data } = await supabase.from('shop_items').select('*').order('id', { ascending: true });
  return (data as AdminSkinItem[] | null) ?? [];
}

export async function adminUpsertItem(payload: {
  id: number;
  name: string;
  rarity: string;
  price: number;
  config: unknown;
  active: boolean;
  description: string;
}): Promise<number> {
  if (!configured) {
    let savedId = payload.id;
    mutateDemo((s) => {
      if (!savedId || savedId <= 0) {
        const existingIds = [
          ...getDemoSkins().map((x) => x.id),
          ...s.customSkins.map((x) => x.id)
        ];
        savedId = Math.max(200, ...existingIds) + 1;
      }
      const nextItem = {
        id: savedId,
        kind: 'skeleton_skin' as const,
        name: payload.name.trim().toUpperCase(),
        description: payload.description.trim(),
        rarity: payload.rarity,
        price: Math.max(0, Math.floor(payload.price)),
        config: payload.config as SkinConfig,
        active: payload.active,
        sort_order: 0
      };
      const idx = s.customSkins.findIndex((x) => x.id === savedId);
      if (idx >= 0) s.customSkins[idx] = nextItem;
      else s.customSkins.unshift(nextItem);
      if (!s.ownedItems.includes(savedId)) s.ownedItems.push(savedId);
    });
    return savedId;
  }
  const { error } = await supabase.rpc('admin_upsert_item', {
    p_id: payload.id,
    p_name: payload.name,
    p_kind: 'skeleton_skin',
    p_description: payload.description,
    p_rarity: payload.rarity,
    p_price: payload.price,
    p_config: payload.config,
    p_active: payload.active
  });
  if (error) throw new Error(error.message);
  return payload.id;
}

export interface TreasuryPool {
  code: string;
  label: string;
  balance: number;
  updated_at: string;
}

export interface TreasurySnapshot {
  id: number;
  wallet_count: number;
  total_user_spendable: number;
  total_user_locked: number;
  total_earned_bucket: number;
  total_purchased_bucket: number;
  total_bonus_bucket: number;
  total_refundable_bucket: number;
  bucket_sum_mismatch: number;
  ledger_net_sum: number;
  wallet_ledger_drift: number;
  minted_today: number;
  spent_today: number;
  created_at: string;
}

export interface TreasurySummary {
  live: {
    wallet_count: number;
    total_spendable: number;
    total_locked: number;
    earned_balance: number;
    purchased_balance: number;
    bonus_balance: number;
    refundable_balance: number;
    lifetime_spent: number;
    minted_today: number;
    spent_today: number;
    bucket_sum_mismatch: number;
    ledger_net_sum: number;
  };
  pools: TreasuryPool[];
  snapshots: TreasurySnapshot[];
}

export async function fetchTreasurySummary(): Promise<TreasurySummary> {
  if (!configured) {
    const s = loadDemoState();
    const earned = s.earnedBalance;
    const bonus = s.bonusBalance;
    const purchased = s.purchasedBalance;
    const refundable = s.refundableBalance;
    const locked = s.lockedBalance;
    const spendable = earned + bonus + purchased + refundable;
    const ledgerNet = s.ledger.reduce((acc, row) => acc + row.delta, 0);
    return {
      live: {
        wallet_count: 1,
        total_spendable: spendable,
        total_locked: locked,
        earned_balance: earned,
        purchased_balance: purchased,
        bonus_balance: bonus,
        refundable_balance: refundable,
        lifetime_spent: s.lifetimeSpent,
        minted_today: s.ledger.filter((r) => r.delta > 0).reduce((a, r) => a + r.delta, 0),
        spent_today: s.ledger.filter((r) => r.delta < 0).reduce((a, r) => a + Math.abs(r.delta), 0),
        bucket_sum_mismatch: s.balance - spendable,
        ledger_net_sum: ledgerNet
      },
      pools: [
        { code: 'reward_pool', label: 'O‘yin mukofotlari fondi', balance: -earned, updated_at: new Date().toISOString() },
        { code: 'bonus_pool', label: 'Bonus va xush kelibsiz fondi', balance: -bonus, updated_at: new Date().toISOString() },
        { code: 'sales_sink', label: 'Do‘kon va Battle Pass tushumi', balance: s.lifetimeSpent, updated_at: new Date().toISOString() },
        { code: 'escrow_pool', label: 'Muzlatilgan duel garovlari', balance: locked, updated_at: new Date().toISOString() }
      ],
      snapshots: []
    };
  }
  const { data, error } = await supabase.rpc('admin_treasury_summary');
  if (error) throw new Error(error.message);
  return data as TreasurySummary;
}

export async function takeTreasurySnapshot(): Promise<TreasurySnapshot> {
  if (!configured) {
    const summary = await fetchTreasurySummary();
    return {
      id: Date.now(),
      wallet_count: summary.live.wallet_count,
      total_user_spendable: summary.live.total_spendable,
      total_user_locked: summary.live.total_locked,
      total_earned_bucket: summary.live.earned_balance,
      total_purchased_bucket: summary.live.purchased_balance,
      total_bonus_bucket: summary.live.bonus_balance,
      total_refundable_bucket: summary.live.refundable_balance,
      bucket_sum_mismatch: summary.live.bucket_sum_mismatch,
      ledger_net_sum: summary.live.ledger_net_sum,
      wallet_ledger_drift: summary.live.total_spendable - summary.live.ledger_net_sum,
      minted_today: summary.live.minted_today,
      spent_today: summary.live.spent_today,
      created_at: new Date().toISOString()
    };
  }
  const { data, error } = await supabase.rpc('admin_take_treasury_snapshot');
  if (error) throw new Error(error.message);
  return data as TreasurySnapshot;
}

export interface PaymentsSummary {
  revenue: {
    uzs_minor: number;
    usd_minor: number;
    eur_minor: number;
  };
  counts: {
    total: number;
    paid: number;
    pending: number;
    refunded: number;
    failed: number;
  };
  packages: import('./payments').YadroPackage[];
  orders: import('./payments').PaymentOrderRow[];
}

export async function fetchPaymentsSummary(): Promise<PaymentsSummary> {
  if (!configured) {
    const { DEFAULT_YADRO_PACKAGES } = await import('./payments');
    return {
      revenue: { uzs_minor: 0, usd_minor: 0, eur_minor: 0 },
      counts: { total: 0, paid: 0, pending: 0, refunded: 0, failed: 0 },
      packages: DEFAULT_YADRO_PACKAGES,
      orders: []
    };
  }
  const { data, error } = await supabase.rpc('admin_payments_summary');
  if (error) throw new Error(error.message);
  return data as PaymentsSummary;
}

export async function toggleYadroPackage(id: string, active: boolean): Promise<void> {
  if (!configured) return;
  const { error } = await supabase.rpc('admin_toggle_yadro_package', {
    p_id: id,
    p_active: active
  });
  if (error) throw new Error(error.message);
}

export interface AdminDropsSummary {
  total_opened: number;
  by_rarity: Record<string, number>;
  configs: import('./drops').DropConfig[];
  recent_history: Array<{
    id: number;
    user_id: string;
    drop_id: string;
    rarity: string;
    reward_type: string;
    reward_name: string;
    reward_amount: number;
    cost_currency: string;
    cost_amount: number;
    created_at: string;
  }>;
  products: import('./payments').ShopProduct[];
}

export async function fetchAdminDropsSummary(): Promise<AdminDropsSummary> {
  if (!configured) {
    const { DEFAULT_DROP_CONFIGS } = await import('./drops');
    const { DEFAULT_SHOP_PRODUCTS } = await import('./payments');
    const s = loadDemoState();
    const history = s.dropHistory ?? [];
    const byRarity: Record<string, number> = {};
    for (const h of history) {
      byRarity[h.rarity] = (byRarity[h.rarity] ?? 0) + 1;
    }
    return {
      total_opened: history.length,
      by_rarity: byRarity,
      configs: s.demoDrops && s.demoDrops.length > 0 ? s.demoDrops : DEFAULT_DROP_CONFIGS,
      recent_history: history.map((h) => ({ ...h, user_id: s.profile.id })),
      products: DEFAULT_SHOP_PRODUCTS
    };
  }
  const { data, error } = await supabase.rpc('admin_drops_summary');
  if (error) throw new Error(error.message);
  return data as AdminDropsSummary;
}

export async function adminUpsertDropConfig(payload: {
  id: string;
  name: string;
  description: string;
  cost_yadro: number | null;
  cost_coins: number | null;
  rarity_weights: Record<string, number>;
  is_event: boolean;
  active: boolean;
  image_key: string;
  ends_at?: string | null;
}): Promise<void> {
  if (!configured) {
    const { DEFAULT_DROP_CONFIGS } = await import('./drops');
    mutateDemo((s) => {
      const list = s.demoDrops && s.demoDrops.length > 0 ? [...s.demoDrops] : [...DEFAULT_DROP_CONFIGS];
      const cleanId = payload.id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const idx = list.findIndex((d) => d.id === cleanId);
      if (idx >= 0) {
        list[idx] = {
          ...list[idx],
          name: payload.name.trim(),
          description: payload.description.trim(),
          cost_yadro: payload.cost_yadro,
          cost_coins: payload.cost_coins,
          rarity_weights: payload.rarity_weights as Record<import('./drops').DropRarity, number>,
          is_event: payload.is_event,
          active: payload.active,
          image_key: payload.image_key,
          ends_at: payload.ends_at ?? null
        };
      } else {
        list.push({
          id: cleanId,
          slug: cleanId,
          name: payload.name.trim(),
          description: payload.description.trim(),
          image_key: payload.image_key,
          cost_yadro: payload.cost_yadro,
          cost_coins: payload.cost_coins,
          rarity_weights: payload.rarity_weights as Record<import('./drops').DropRarity, number>,
          is_event: payload.is_event,
          ends_at: payload.ends_at ?? null,
          active: payload.active,
          sort_order: list.length + 1,
          rewards: []
        });
      }
      s.demoDrops = list;
    });
    return;
  }
  const { error } = await supabase.rpc('admin_upsert_drop_config', {
    p_id: payload.id,
    p_name: payload.name,
    p_description: payload.description,
    p_cost_yadro: payload.cost_yadro,
    p_cost_coins: payload.cost_coins,
    p_rarity_weights: payload.rarity_weights,
    p_is_event: payload.is_event,
    p_active: payload.active,
    p_image_key: payload.image_key,
    p_ends_at: payload.ends_at ?? null
  });
  if (error) throw new Error(error.message);
}

export async function adminUpsertDropReward(payload: {
  id: number;
  drop_id: string;
  rarity: import('./drops').DropRarity;
  reward_type: import('./drops').DropRewardType;
  name: string;
  description: string;
  amount: number;
  weight: number;
  shop_item_id?: number | null;
  is_limited?: boolean;
  active?: boolean;
}): Promise<void> {
  if (!configured) {
    const { DEFAULT_DROP_CONFIGS } = await import('./drops');
    mutateDemo((s) => {
      const list = s.demoDrops && s.demoDrops.length > 0 ? [...s.demoDrops] : [...DEFAULT_DROP_CONFIGS];
      const cfg = list.find((d) => d.id === payload.drop_id);
      if (!cfg) return;
      const rw = {
        id: payload.id > 0 ? payload.id : Date.now(),
        drop_id: payload.drop_id,
        rarity: payload.rarity,
        reward_type: payload.reward_type,
        name: payload.name.trim(),
        description: payload.description.trim(),
        amount: Math.max(0, Math.floor(payload.amount)),
        weight: Math.max(1, Math.floor(payload.weight)),
        shop_item_id: payload.shop_item_id ?? null,
        is_limited: Boolean(payload.is_limited),
        active: payload.active !== false
      };
      const idx = cfg.rewards.findIndex((r) => r.id === payload.id);
      if (idx >= 0) cfg.rewards[idx] = rw;
      else cfg.rewards.push(rw);
      s.demoDrops = list;
    });
    return;
  }
  const { error } = await supabase.rpc('admin_upsert_drop_reward', {
    p_id: payload.id,
    p_drop_id: payload.drop_id,
    p_rarity: payload.rarity,
    p_reward_type: payload.reward_type,
    p_name: payload.name,
    p_description: payload.description,
    p_amount: payload.amount,
    p_weight: payload.weight,
    p_shop_item_id: payload.shop_item_id ?? null,
    p_is_limited: Boolean(payload.is_limited),
    p_active: payload.active !== false
  });
  if (error) throw new Error(error.message);
}

export async function adminDeleteDropReward(rewardId: number): Promise<void> {
  if (!configured) {
    const { DEFAULT_DROP_CONFIGS } = await import('./drops');
    mutateDemo((s) => {
      const list = s.demoDrops && s.demoDrops.length > 0 ? [...s.demoDrops] : [...DEFAULT_DROP_CONFIGS];
      for (const cfg of list) {
        cfg.rewards = cfg.rewards.filter((r) => r.id !== rewardId);
      }
      s.demoDrops = list;
    });
    return;
  }
  const { error } = await supabase.rpc('admin_delete_drop_reward', {
    p_reward_id: rewardId
  });
  if (error) throw new Error(error.message);
}

export async function adminToggleShopProduct(id: string, active: boolean): Promise<void> {
  if (!configured) return;
  const { error } = await supabase.rpc('admin_toggle_shop_product', {
    p_id: id,
    p_active: active
  });
  if (error) throw new Error(error.message);
}

