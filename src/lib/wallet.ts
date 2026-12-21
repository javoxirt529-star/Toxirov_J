import { supabase, configured } from './supabase';
import { loadDemoState } from './demoStore';

export interface Wallet {
  user_id: string;
  balance: number;
  total_earned: number;
  updated_at?: string;
}

export interface LedgerEntry {
  id: number;
  delta: number;
  reason: string;
  ref_id: string | null;
  created_at: string;
}

export const REASON_LABELS: Record<string, string> = {
  boss: 'Boss g‘alabasi',
  boss_win: 'Boss g‘alabasi',
  duel: 'Duel g‘alabasi',
  duel_win: 'Duel g‘alabasi',
  shop: 'Do‘kon xaridi',
  purchase: 'Do‘kon xaridi',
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
  admin: 'Balans tuzatish',
  admin_grant: 'Admin sovg‘asi',
  admin_adjust: 'Balans tuzatish'
};

export async function fetchWallet(userId: string): Promise<Wallet | null> {
  if (!configured) {
    const s = loadDemoState();
    return { user_id: userId, balance: s.balance, total_earned: s.totalEarned, updated_at: new Date().toISOString() };
  }
  const { data } = await supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle();
  return (data as Wallet | null) ?? null;
}

export async function fetchLedger(userId: string, limit = 15): Promise<LedgerEntry[]> {
  if (!configured) {
    return loadDemoState().ledger.slice(0, limit);
  }
  const { data } = await supabase
    .from('wallet_ledger')
    .select('id, delta, reason, ref_id, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data as LedgerEntry[] | null) ?? [];
}
