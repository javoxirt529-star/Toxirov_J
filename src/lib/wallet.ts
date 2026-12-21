import { supabase, configured } from './supabase';
import { loadDemoState } from './demoStore';
import type { YadroBucket } from './economy';

export interface Wallet {
  user_id: string;
  balance: number;
  total_earned: number;
  earned_balance?: number;
  purchased_balance?: number;
  bonus_balance?: number;
  locked_balance?: number;
  refundable_balance?: number;
  coins_balance?: number;
  lifetime_spent?: number;
  welcome_bonus_claimed?: boolean;
  updated_at?: string;
}

export interface LedgerEntry {
  id: number;
  delta: number;
  reason: string;
  ref_id: string | null;
  bucket?: YadroBucket;
  balance_after?: number | null;
  created_at: string;
}

export interface WelcomeBonusResult {
  awarded: boolean;
  amount: number;
  balance: number;
}

export const REASON_LABELS: Record<string, string> = {
  boss: 'Boss g‘alabasi',
  boss_win: 'Boss g‘alabasi',
  duel: 'Duel g‘alabasi',
  duel_win: 'Duel g‘alabasi',
  duel_stake: 'Duel garovi (muzlatildi)',
  duel_refund: 'Duel garovi qaytarildi',
  shop: 'Do‘kon xaridi',
  purchase: 'Do‘kon xaridi',
  drop_open: 'Sanduq ochildi',
  drop_reward: 'Drop mukofoti',
  vip_purchase: 'VIP xarid',
  bundle_purchase: 'To‘plam xaridi',
  product_purchase: 'Do‘kon mahsuloti',
  daily: 'Kunlik bonus',
  daily_login: '365-kunlik mukofot',
  welcome_bonus: 'Xush kelibsiz bonusi',
  combo_bonus: 'Kombo bonusi',
  referral: 'Do‘st taklifi',
  quest: 'Vazifa mukofoti',
  quest_chain: 'Zanjir mukofoti',
  achievement: 'Yutuq mukofoti',
  battle_pass: 'Battle Pass',
  battle_pass_premium: 'Premium Battle Pass',
  battle_pass_reward: 'Battle Pass sovg‘asi',
  payment_credit: 'YADRO xaridi',
  payment_refund: 'To‘lov qaytarilishi',
  admin: 'Balans tuzatish',
  admin_grant: 'Admin sovg‘asi',
  admin_adjust: 'Balans tuzatish'
};

export const BUCKET_LABELS: Record<YadroBucket, string> = {
  earned: 'Ishlab topilgan',
  bonus: 'Bonus',
  purchased: 'Xarid qilingan',
  refundable: 'Qaytariladigan',
  locked: 'Muzlatilgan'
};

export async function fetchWallet(userId: string): Promise<Wallet | null> {
  if (!configured) {
    const s = loadDemoState();
    return {
      user_id: userId,
      balance: s.balance,
      total_earned: s.totalEarned,
      earned_balance: s.earnedBalance,
      purchased_balance: s.purchasedBalance,
      bonus_balance: s.bonusBalance,
      locked_balance: s.lockedBalance,
      refundable_balance: s.refundableBalance,
      coins_balance: s.coinsBalance ?? 0,
      lifetime_spent: s.lifetimeSpent,
      welcome_bonus_claimed: s.welcomeBonusAwarded,
      updated_at: new Date().toISOString()
    };
  }
  const { data: rpcData, error: rpcError } = await supabase.rpc('get_my_wallet');
  if (!rpcError && rpcData && typeof rpcData === 'object') {
    return rpcData as Wallet;
  }
  // Safe fallback if phase24 SQL has not been executed on the user's Supabase project yet
  const { data } = await supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle();
  return (data as Wallet | null) ?? null;
}

export async function claimWelcomeBonus(): Promise<WelcomeBonusResult | null> {
  if (!configured) return null;
  const { data, error } = await supabase.rpc('claim_welcome_bonus');
  if (error || !data || typeof data !== 'object') return null;
  return data as WelcomeBonusResult;
}

export async function fetchLedger(userId: string, limit = 15): Promise<LedgerEntry[]> {
  if (!configured) {
    return loadDemoState().ledger.slice(0, limit);
  }
  const { data, error } = await supabase
    .from('wallet_ledger')
    .select('id, delta, reason, ref_id, bucket, balance_after, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (!error && data) {
    return data as LedgerEntry[];
  }
  // Legacy schema fallback before phase24 columns exist
  const { data: legacy } = await supabase
    .from('wallet_ledger')
    .select('id, delta, reason, ref_id, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (legacy as LedgerEntry[] | null) ?? [];
}
