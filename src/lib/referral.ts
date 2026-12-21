import { supabase, configured } from './supabase';
import { demoClaimDaily, loadDemoState, mutateDemo, pushDemoLedger } from './demoStore';

export interface ReferralInfo {
  code: string | null;
  count: number;
  can_apply: boolean;
}

export async function getReferralInfo(): Promise<ReferralInfo> {
  if (!configured) {
    const s = loadDemoState();
    return { code: s.profile.referral_code, count: s.referralCount, can_apply: false };
  }
  const { data, error } = await supabase.rpc('get_referral_info');
  if (error || !data) return { code: null, count: 0, can_apply: false };
  return data as ReferralInfo;
}

export async function applyReferral(code: string): Promise<void> {
  if (!configured) {
    mutateDemo((s) => {
      s.referralCount += 1;
      pushDemoLedger(s, 20, 'referral', code);
    });
    return;
  }
  const { error } = await supabase.rpc('apply_referral', { p_code: code });
  if (error) throw new Error(error.message);
}

export async function claimDailyBonus(): Promise<{ reward: number; streak: number }> {
  if (!configured) {
    const res = demoClaimDaily();
    return { reward: res.reward, streak: res.streak };
  }
  const { data, error } = await supabase.rpc('claim_daily_bonus');
  if (error) throw new Error(error.message);
  const d = data as { reward?: number; reward_amount?: number; streak?: number; streak_day?: number };
  return {
    reward: d.reward ?? d.reward_amount ?? 0,
    streak: d.streak ?? d.streak_day ?? 1
  };
}
