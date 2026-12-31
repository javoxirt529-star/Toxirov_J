import { BOSSES, WELCOME_BONUS_YADRO, getLevelInfo, getDailyRewardForDay, getBattlePassXpForLevel } from '../levels';
import type { ShopItem } from './shop';
import { applyBucketDelta, type YadroBucket } from './economy';
import type { DropConfig, DropRarity, DropRewardType } from './drops';
import { tryConsumeWeeklyShield } from './yaradorBoss';

export interface DemoDropHistoryItem {
  id: number;
  drop_id: string;
  reward_id?: number | null;
  rarity: DropRarity;
  reward_type: DropRewardType;
  reward_name: string;
  reward_amount: number;
  cost_currency: 'yadro' | 'coins' | 'free_event';
  cost_amount: number;
  idempotency_key?: string;
  created_at: string;
}

export interface DemoDropInventoryItem {
  id: number;
  item_key: string;
  rarity: DropRarity;
  reward_type: DropRewardType;
  name: string;
  description: string;
  image_url?: string | null;
  quantity: number;
  acquired_at: string;
}

export const OWNER_EMAIL = 'javoxirt524@gmail.com';

export function isOwnerEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase() === OWNER_EMAIL);
}

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export interface DemoProfile {
  id: string;
  email: string | null;
  full_name: string;
  username: string;
  xp: number;
  pushups: number;
  completed: number[];
  best_streak: number;
  streak: number;
  last_active_date: string | null;
  last_rep_at: string | null;
  is_admin: boolean;
  banned: boolean;
  anomaly_flags: number;
  created_at: string;
  referral_code: string | null;
  referred_by: string | null;
  last_bonus_date: string | null;
  bonus_streak: number;
  avatar_id?: string;
  country?: string | null;
  city?: string | null;
  is_test?: boolean;
}

export interface DemoLedgerEntry {
  id: number;
  delta: number;
  reason: string;
  ref_id: string | null;
  bucket?: YadroBucket;
  balance_after?: number;
  created_at: string;
}

export interface DemoBPState {
  level: number;
  xp: number;
  premium_until: string | null;
  claimed_milestones: number[];
  claimed_levels: number[];
}

export interface DemoState {
  signedIn: boolean;
  welcomeBonusAwarded: boolean;
  welcomeBonusPending: boolean;
  profile: DemoProfile;
  balance: number;
  totalEarned: number;
  earnedBalance: number;
  purchasedBalance: number;
  bonusBalance: number;
  lockedBalance: number;
  refundableBalance: number;
  lifetimeSpent: number;
  ledger: DemoLedgerEntry[];
  ownedItems: number[];
  equippedSkinId: number;
  customSkins: ShopItem[];
  achievements: string[];
  bp: DemoBPState;
  dailyClaimedDate: string | null;
  dailyStreakDay: number;
  claimedMilestones: number[];
  todayReps: number;
  todayBosses: number;
  weeklyReps: number;
  weeklyBosses: number;
  claimedQuestIds: number[];
  activeChainKeys: Record<string, { step: number; progress: number }>;
  bossSessionReps: Record<number, number>;
  referralCount: number;
  nextLedgerId: number;
  coinsBalance?: number;
  vipUntil?: string | null;
  dropHistory?: DemoDropHistoryItem[];
  dropInventory?: DemoDropInventoryItem[];
  demoDrops?: DropConfig[];
  claimedRealmDrops?: number[];
}

const KEY = 'pl_demo_state_v2';
const ACCOUNTS_KEY = 'pl_demo_accounts_v1';
const ACTIVE_EMAIL_KEY = 'pl_demo_active_email_v1';
const CUSTOM_SKINS_KEY = 'pl_demo_custom_skins_v1';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Deterministic non-email public handle so email addresses never leak to leaderboards. */
function deriveUsername(email: string): string {
  let hash = 2166136261;
  const clean = normalizeEmail(email) || 'jangchi';
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = (hash >>> 0).toString(36).slice(0, 6).padEnd(4, '0');
  return `jangchi_${code}`;
}

function deriveDisplayName(_email: string, provided?: string): string {
  const clean = provided?.trim();
  if (clean && clean.length >= 2 && !clean.includes('@')) return clean.slice(0, 32);
  return 'Jangchi';
}

function loadGlobalCustomSkins(): ShopItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SKINS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveGlobalCustomSkins(skins: ShopItem[]): void {
  try {
    localStorage.setItem(CUSTOM_SKINS_KEY, JSON.stringify(skins));
  } catch {
    // ignore storage errors
  }
}

function loadAccounts(): Record<string, DemoState> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, DemoState>;
  } catch {
    return {};
  }
}

function saveAccounts(accounts: Record<string, DemoState>): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage errors
  }
}

/** Creates a brand-new player account with the +25 YADRO welcome bonus. */
export function createFreshAccountState(email: string, fullName?: string): DemoState {
  const now = new Date().toISOString();
  const cleanEmail = normalizeEmail(email);
  const admin = isOwnerEmail(cleanEmail);
  return {
    signedIn: true,
    welcomeBonusAwarded: true,
    welcomeBonusPending: true,
    profile: {
      id: `demo-${deriveUsername(cleanEmail)}`,
      email: cleanEmail,
      full_name: deriveDisplayName(cleanEmail, fullName),
      username: deriveUsername(cleanEmail),
      xp: 0,
      pushups: 0,
      completed: [],
      best_streak: 1,
      streak: 1,
      last_active_date: todayIso(),
      last_rep_at: null,
      is_admin: admin,
      banned: false,
      anomaly_flags: 0,
      created_at: now,
      referral_code: deriveUsername(cleanEmail).toUpperCase().slice(0, 6) || 'LEGEND',
      referred_by: null,
      last_bonus_date: null,
      bonus_streak: 0,
      avatar_id: 'cinder'
    },
    balance: WELCOME_BONUS_YADRO,
    totalEarned: WELCOME_BONUS_YADRO,
    earnedBalance: 0,
    purchasedBalance: 0,
    bonusBalance: WELCOME_BONUS_YADRO,
    lockedBalance: 0,
    refundableBalance: 0,
    lifetimeSpent: 0,
    ledger: [
      {
        id: 1,
        delta: WELCOME_BONUS_YADRO,
        reason: 'welcome_bonus',
        ref_id: 'first_login',
        bucket: 'bonus',
        balance_after: WELCOME_BONUS_YADRO,
        created_at: now
      }
    ],
    ownedItems: [1],
    equippedSkinId: 1,
    customSkins: loadGlobalCustomSkins(),
    achievements: [],
    bp: {
      level: 1,
      xp: 0,
      premium_until: null,
      claimed_milestones: [],
      claimed_levels: []
    },
    dailyClaimedDate: null,
    dailyStreakDay: 0,
    claimedMilestones: [],
    todayReps: 0,
    todayBosses: 0,
    weeklyReps: 0,
    weeklyBosses: 0,
    claimedQuestIds: [],
    activeChainKeys: {
      chain_novice_path: { step: 1, progress: 0 }
    },
    bossSessionReps: {},
    referralCount: 0,
    nextLedgerId: 2,
    coinsBalance: 400,
    vipUntil: null,
    dropHistory: [],
    dropInventory: [],
    claimedRealmDrops: []
  };
}

export function createInitialDemoState(): DemoState {
  const now = new Date().toISOString();
  return {
    signedIn: false,
    welcomeBonusAwarded: true,
    welcomeBonusPending: false,
    profile: {
      id: 'demo-user-01',
      email: null,
      full_name: 'Javohir Temirov',
      username: 'iron_legend',
      xp: 1620,
      pushups: 248,
      completed: [1, 13, 2, 14],
      best_streak: 9,
      streak: 6,
      last_active_date: todayIso(),
      last_rep_at: now,
      is_admin: false,
      banned: false,
      anomaly_flags: 0,
      created_at: now,
      referral_code: 'LEGEND',
      referred_by: null,
      last_bonus_date: null,
      bonus_streak: 5,
      avatar_id: 'toxin'
    },
    balance: 1450,
    totalEarned: 2180,
    earnedBalance: 1350,
    purchasedBalance: 0,
    bonusBalance: 100,
    lockedBalance: 0,
    refundableBalance: 0,
    lifetimeSpent: 730,
    ledger: [
      { id: 1, delta: 200, reason: 'battle_pass_reward', ref_id: 'bp_5', bucket: 'earned', balance_after: 1450, created_at: now },
      { id: 2, delta: -150, reason: 'purchase', ref_id: 'item_13', bucket: 'earned', balance_after: 1250, created_at: now },
      { id: 3, delta: 25, reason: 'daily_login', ref_id: 'day_5', bucket: 'earned', balance_after: 1400, created_at: now },
      { id: 4, delta: 14, reason: 'boss_win', ref_id: 'boss_3', bucket: 'earned', balance_after: 1375, created_at: now }
    ],
    ownedItems: [1, 13, 18, 22],
    equippedSkinId: 22,
    customSkins: loadGlobalCustomSkins(),
    achievements: ['first_rep', 'first_boss', 'pushups_100'],
    bp: {
      level: 12,
      xp: 480,
      premium_until: null,
      claimed_milestones: [10],
      claimed_levels: [1, 2, 3, 4, 5]
    },
    dailyClaimedDate: null,
    dailyStreakDay: 6,
    claimedMilestones: [],
    todayReps: 18,
    todayBosses: 1,
    weeklyReps: 92,
    weeklyBosses: 3,
    claimedQuestIds: [],
    activeChainKeys: {
      chain_novice_path: { step: 2, progress: 3 }
    },
    bossSessionReps: {},
    referralCount: 4,
    nextLedgerId: 5,
    coinsBalance: 600,
    vipUntil: null,
    dropHistory: [],
    dropInventory: [],
    claimedRealmDrops: []
  };
}

/**
 * Signs in or registers a local account strictly by email.
 * First-time emails automatically receive +25 YADRO welcome bonus.
 */
export function signInDemoWithEmail(
  email: string,
  fullName?: string,
  location?: { country?: string | null; city?: string | null }
): { state: DemoState; isNewUser: boolean; bonusAwarded: number } {
  const cleanEmail = normalizeEmail(email);
  const accounts = loadAccounts();
  const existing = accounts[cleanEmail];
  let isNewUser = false;
  let bonusAwarded = 0;
  let state: DemoState;

  if (existing) {
    state = {
      ...createFreshAccountState(cleanEmail, fullName),
      ...existing,
      signedIn: true,
      customSkins: loadGlobalCustomSkins(),
      profile: {
        ...existing.profile,
        email: cleanEmail,
        full_name: fullName?.trim() ? fullName.trim() : existing.profile.full_name,
        country: location?.country !== undefined ? location.country : existing.profile.country ?? null,
        city: location?.city !== undefined ? location.city : existing.profile.city ?? null,
        is_admin: isOwnerEmail(cleanEmail)
      },
      bp: { ...createFreshAccountState(cleanEmail).bp, ...(existing.bp ?? {}) },
      activeChainKeys: existing.activeChainKeys ?? { chain_novice_path: { step: 1, progress: 0 } }
    };
    if (!state.welcomeBonusAwarded) {
      state.welcomeBonusAwarded = true;
      state.welcomeBonusPending = true;
      pushDemoLedger(state, WELCOME_BONUS_YADRO, 'welcome_bonus', 'first_login');
      bonusAwarded = WELCOME_BONUS_YADRO;
    }
  } else {
    state = createFreshAccountState(cleanEmail, fullName);
    if (location?.country) state.profile.country = location.country;
    if (location?.city) state.profile.city = location.city;
    isNewUser = true;
    bonusAwarded = WELCOME_BONUS_YADRO;
  }

  accounts[cleanEmail] = state;
  saveAccounts(accounts);
  try {
    localStorage.setItem(ACTIVE_EMAIL_KEY, cleanEmail);
  } catch {
    // ignore
  }
  saveDemoState(state);
  return { state, isNewUser, bonusAwarded };
}

export function clearDemoWelcomePending(): void {
  mutateDemo((s) => {
    s.welcomeBonusPending = false;
  });
}

export function loadDemoState(): DemoState {
  try {
    const activeEmail = normalizeEmail(localStorage.getItem(ACTIVE_EMAIL_KEY));
    if (activeEmail) {
      const accounts = loadAccounts();
      const acct = accounts[activeEmail];
      if (acct) {
        const base = createFreshAccountState(activeEmail);
        const mergedProfile = { ...base.profile, ...(acct.profile ?? {}) };
        mergedProfile.is_admin = isOwnerEmail(mergedProfile.email);
        return {
          ...base,
          ...acct,
          profile: mergedProfile,
          customSkins: loadGlobalCustomSkins(),
          bp: { ...base.bp, ...(acct.bp ?? {}) },
          activeChainKeys: acct.activeChainKeys ?? base.activeChainKeys,
          claimedRealmDrops: Array.isArray(acct.claimedRealmDrops) ? acct.claimedRealmDrops : []
        };
      }
    }

    const raw = localStorage.getItem(KEY);
    if (!raw) return createInitialDemoState();
    const parsed = JSON.parse(raw) as Partial<DemoState>;
    const base = createInitialDemoState();
    const mergedProfile = { ...base.profile, ...(parsed.profile ?? {}) };
    mergedProfile.is_admin = isOwnerEmail(mergedProfile.email);
    const globalSkins = loadGlobalCustomSkins();
    const mergedBalance = typeof parsed.balance === 'number' ? parsed.balance : base.balance;
    const hasBuckets =
      typeof parsed.earnedBalance === 'number' ||
      typeof parsed.bonusBalance === 'number' ||
      typeof parsed.purchasedBalance === 'number' ||
      typeof parsed.refundableBalance === 'number';
    return {
      ...base,
      ...parsed,
      balance: mergedBalance,
      earnedBalance: hasBuckets ? (parsed.earnedBalance ?? 0) : mergedBalance,
      purchasedBalance: hasBuckets ? (parsed.purchasedBalance ?? 0) : 0,
      bonusBalance: hasBuckets ? (parsed.bonusBalance ?? 0) : 0,
      lockedBalance: typeof parsed.lockedBalance === 'number' ? parsed.lockedBalance : 0,
      refundableBalance: hasBuckets ? (parsed.refundableBalance ?? 0) : 0,
      lifetimeSpent: typeof parsed.lifetimeSpent === 'number' ? parsed.lifetimeSpent : 0,
      profile: mergedProfile,
      customSkins: globalSkins.length > 0 ? globalSkins : Array.isArray(parsed.customSkins) ? parsed.customSkins : [],
      bp: { ...base.bp, ...(parsed.bp ?? {}) },
      activeChainKeys: parsed.activeChainKeys ?? base.activeChainKeys,
      coinsBalance: typeof parsed.coinsBalance === 'number' ? parsed.coinsBalance : (base.coinsBalance ?? 1000),
      vipUntil: parsed.vipUntil ?? null,
      dropHistory: Array.isArray(parsed.dropHistory) ? parsed.dropHistory : [],
      dropInventory: Array.isArray(parsed.dropInventory) ? parsed.dropInventory : [],
      demoDrops: Array.isArray(parsed.demoDrops) ? parsed.demoDrops : undefined,
      claimedRealmDrops: Array.isArray(parsed.claimedRealmDrops) ? parsed.claimedRealmDrops : []
    };
  } catch {
    return createInitialDemoState();
  }
}

export function saveDemoState(state: DemoState): void {
  try {
    state.profile.is_admin = isOwnerEmail(state.profile.email);
    if (Array.isArray(state.customSkins)) {
      saveGlobalCustomSkins(state.customSkins);
    }
    const email = normalizeEmail(state.profile.email);
    if (email) {
      const accounts = loadAccounts();
      accounts[email] = state;
      saveAccounts(accounts);
      localStorage.setItem(ACTIVE_EMAIL_KEY, email);
    }
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function mutateDemo(fn: (s: DemoState) => void): DemoState {
  const s = loadDemoState();
  fn(s);
  saveDemoState(s);
  return s;
}

export function pushDemoLedger(s: DemoState, delta: number, reason: string, refId?: string) {
  const { next, bucket } = applyBucketDelta(
    {
      earned_balance: s.earnedBalance ?? s.balance,
      purchased_balance: s.purchasedBalance ?? 0,
      bonus_balance: s.bonusBalance ?? 0,
      locked_balance: s.lockedBalance ?? 0,
      refundable_balance: s.refundableBalance ?? 0
    },
    delta,
    reason
  );
  s.earnedBalance = next.earned_balance;
  s.purchasedBalance = next.purchased_balance;
  s.bonusBalance = next.bonus_balance;
  s.lockedBalance = next.locked_balance;
  s.refundableBalance = next.refundable_balance;
  s.balance = next.earned_balance + next.purchased_balance + next.bonus_balance + next.refundable_balance;
  if (delta > 0) s.totalEarned += delta;
  if (delta < 0) s.lifetimeSpent = (s.lifetimeSpent ?? 0) + Math.abs(delta);

  s.ledger.unshift({
    id: s.nextLedgerId++,
    delta,
    reason,
    ref_id: refId ?? null,
    bucket,
    balance_after: s.balance,
    created_at: new Date().toISOString()
  });
  if (s.ledger.length > 40) s.ledger.length = 40;
}

export function awardDemoBpXp(s: DemoState, amount: number) {
  s.bp.xp += amount;
  while (s.bp.level < 500 && s.bp.xp >= getBattlePassXpForLevel(s.bp.level)) {
    s.bp.xp -= getBattlePassXpForLevel(s.bp.level);
    s.bp.level += 1;
  }
}

export function syncDemoAchievements(s: DemoState) {
  const lvl = getLevelInfo(s.profile.xp).level;
  const bestStreak = Math.max(s.profile.best_streak || 0, s.profile.streak || 0);
  const next: string[] = [];
  if (s.profile.pushups >= 1) next.push('first_rep');
  if (s.profile.completed.length >= 1) next.push('first_boss');
  if (s.profile.pushups >= 100) next.push('pushups_100');
  if (s.profile.pushups >= 500) next.push('pushups_500');
  if (s.profile.pushups >= 1000) next.push('pushups_1000');
  if (lvl >= 10) next.push('level_10');
  if (lvl >= 25) next.push('level_25');
  if (lvl >= 50) next.push('level_50');
  if (bestStreak >= 7) next.push('streak_7');
  s.achievements = next;
}

export function demoRecordRep(bossId: number, damage: number = 1, targetHp?: number) {
  let result = {
    session_reps: 0,
    boss_defeated: false,
    boss_xp: 0,
    currency: 0,
    leveled_up: false,
    old_level: 1,
    level: 1,
    time_expired: false,
    offline: false
  };

  const dmg = Math.max(1, Math.round(damage));

  mutateDemo((s) => {
    const oldLevel = getLevelInfo(s.profile.xp).level;
    const boss = BOSSES.find((b) => b.id === bossId);
    const prevReps = s.bossSessionReps[bossId] ?? 0;
    const nextReps = prevReps + dmg;
    s.bossSessionReps[bossId] = nextReps;
    s.profile.pushups += 1;
    s.profile.xp += 5;
    const today = todayIso();
    const prevDate = s.profile.last_active_date;
    if (prevDate !== today) {
      if (prevDate) {
        const diffDays = Math.round(
          (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${prevDate}T00:00:00Z`)) / 86400000
        );
        if (diffDays === 1) {
          s.profile.streak = (s.profile.streak || 0) + 1;
        } else if (diffDays === 2 && tryConsumeWeeklyShield(s.profile.id)) {
          // Weekly streak shield protected the 1 missed day
          s.profile.streak = (s.profile.streak || 0) + 1;
        } else if (diffDays > 1) {
          s.profile.streak = 1;
        }
      } else {
        s.profile.streak = Math.max(1, s.profile.streak || 1);
      }
      s.profile.best_streak = Math.max(s.profile.best_streak || 0, s.profile.streak || 0);
    }

    s.profile.last_rep_at = new Date().toISOString();
    s.profile.last_active_date = today;
    s.todayReps += 1;
    s.weeklyReps += 1;
    awardDemoBpXp(s, 12);

    let defeated = false;
    let bossXp = 0;
    let currency = 0;
    const effectiveGoal = targetHp && targetHp > 0 ? targetHp : boss?.hp ?? Infinity;

    if (boss && nextReps >= effectiveGoal) {
      defeated = true;
      bossXp = boss.xp;
      s.bossSessionReps[bossId] = 0;
      if (!s.profile.completed.includes(boss.id)) {
        s.profile.completed.push(boss.id);
        s.profile.xp += boss.xp;
        currency = boss.reward;
        pushDemoLedger(s, currency, 'boss_win', `boss_${boss.id}`);
        s.todayBosses += 1;
        s.weeklyBosses += 1;
        awardDemoBpXp(s, 80);
      } else {
        currency = Math.max(2, Math.floor(boss.reward * 0.25));
        pushDemoLedger(s, currency, 'boss_win', `boss_practice_${boss.id}`);
      }
    }

    syncDemoAchievements(s);
    const newLevel = getLevelInfo(s.profile.xp).level;
    result = {
      session_reps: nextReps,
      boss_defeated: defeated,
      boss_xp: bossXp,
      currency,
      leveled_up: newLevel > oldLevel,
      old_level: oldLevel,
      level: newLevel,
      time_expired: false,
      offline: false
    };
  });

  return result;
}

export function awardDemoDefeatXp(amount: number) {
  if (amount <= 0) return;
  mutateDemo((s) => {
    s.profile.xp += Math.round(amount);
    syncDemoAchievements(s);
  });
}

export function resetDemoBossSession(bossId: number) {
  mutateDemo((s) => {
    s.bossSessionReps[bossId] = 0;
  });
}

export function demoClaimDaily() {
  const s = loadDemoState();
  const today = todayIso();
  if (s.dailyClaimedDate === today) {
    throw new Error('already_claimed');
  }
  const nextDay = Math.min(365, (s.dailyStreakDay || 0) + 1);
  const reward = getDailyRewardForDay(nextDay);
  s.dailyClaimedDate = today;
  s.dailyStreakDay = nextDay;
  s.profile.last_bonus_date = today;
  s.profile.bonus_streak = nextDay;
  if (reward.isMilestone && !s.claimedMilestones.includes(nextDay)) {
    s.claimedMilestones.push(nextDay);
  }
  pushDemoLedger(s, reward.amount, 'daily_login', `day_${nextDay}`);
  awardDemoBpXp(s, 40);
  saveDemoState(s);

  return {
    success: true,
    reward: reward.amount,
    reward_amount: reward.amount,
    streak: nextDay,
    streak_day: nextDay,
    is_milestone: reward.isMilestone,
    milestone_name: reward.milestoneName,
    next_milestone_day: [7, 14, 30, 60, 100, 180, 365].find((m) => m > nextDay) ?? null
  };
}
