import { supabase, configured } from './supabase';
import { loadDemoState, mutateDemo, pushDemoLedger, awardDemoBpXp } from './demoStore';

export interface DailyMission {
  id: number;
  label: string;
  type: string;
  progress: number;
  target: number;
  bonus_xp: number;
  done: boolean;
}

export interface QuestWithProgress {
  id: number;
  key: string;
  type: 'daily' | 'weekly';
  category: string;
  difficulty: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  completed: boolean;
  can_claim: boolean;
  claimed: boolean;
  period_start: string;
  reward_xp: number;
  reward_currency: number;
  reward_battlepass_xp: number;
  reward_item_id: number | null;
}

export interface QuestChainState {
  chain: {
    id: number;
    key: string;
    title: string;
    description: string;
    difficulty: string;
    reward_xp: number;
    reward_currency: number;
    reward_item_id: number | null;
    total_steps?: number;
  };
  current_step: number;
  total_steps: number;
  started: boolean;
  completed: boolean;
  step_quest: {
    title: string;
    description: string;
    category: string;
    difficulty: string;
    target_json?: { value: number };
  };
  step_progress: number;
  step_completed: boolean;
}

export interface QuestState {
  daily: QuestWithProgress[];
  weekly: QuestWithProgress[];
  chains: QuestChainState[];
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function weekStartStr(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff)).toISOString().slice(0, 10);
}

function buildDemoQuestState(): QuestState {
  const s = loadDemoState();
  const today = todayStr();
  const week = weekStartStr();

  const daily: QuestWithProgress[] = [
    {
      id: 101,
      key: 'daily_push_20',
      type: 'daily',
      category: 'pushups',
      difficulty: 'easy',
      title: 'Isinish: 20 push-up',
      description: 'Bugungi mashg‘ulotda 20 ta to‘g‘ri push-up bajaring.',
      target: 20,
      progress: Math.min(20, s.todayReps),
      completed: s.todayReps >= 20,
      can_claim: s.todayReps >= 20 && !s.claimedQuestIds.includes(101),
      claimed: s.claimedQuestIds.includes(101),
      period_start: today,
      reward_xp: 80,
      reward_currency: 15,
      reward_battlepass_xp: 50,
      reward_item_id: null
    },
    {
      id: 102,
      key: 'daily_boss_1',
      type: 'daily',
      category: 'bosses',
      difficulty: 'medium',
      title: 'Arena sinovi',
      description: 'Bugun kamida 1 ta bossni mag‘lub eting.',
      target: 1,
      progress: Math.min(1, s.todayBosses),
      completed: s.todayBosses >= 1,
      can_claim: s.todayBosses >= 1 && !s.claimedQuestIds.includes(102),
      claimed: s.claimedQuestIds.includes(102),
      period_start: today,
      reward_xp: 120,
      reward_currency: 25,
      reward_battlepass_xp: 80,
      reward_item_id: null
    },
    {
      id: 103,
      key: 'daily_push_50',
      type: 'daily',
      category: 'pushups',
      difficulty: 'hard',
      title: 'Temir seriya: 50 push-up',
      description: 'Bir kunda 50 ta push-up bilan kuchingizni isbotlang.',
      target: 50,
      progress: Math.min(50, s.todayReps),
      completed: s.todayReps >= 50,
      can_claim: s.todayReps >= 50 && !s.claimedQuestIds.includes(103),
      claimed: s.claimedQuestIds.includes(103),
      period_start: today,
      reward_xp: 220,
      reward_currency: 45,
      reward_battlepass_xp: 130,
      reward_item_id: null
    }
  ];

  const weekly: QuestWithProgress[] = [
    {
      id: 201,
      key: 'weekly_push_200',
      type: 'weekly',
      category: 'pushups',
      difficulty: 'medium',
      title: 'Haftalik intizom',
      description: 'Hafta davomida 200 ta push-up bajaring.',
      target: 200,
      progress: Math.min(200, s.weeklyReps),
      completed: s.weeklyReps >= 200,
      can_claim: s.weeklyReps >= 200 && !s.claimedQuestIds.includes(201),
      claimed: s.claimedQuestIds.includes(201),
      period_start: week,
      reward_xp: 400,
      reward_currency: 90,
      reward_battlepass_xp: 250,
      reward_item_id: null
    },
    {
      id: 202,
      key: 'weekly_boss_5',
      type: 'weekly',
      category: 'bosses',
      difficulty: 'extreme',
      title: 'Boss ovchisi',
      description: 'Bir haftada 5 ta bossni mag‘lub eting.',
      target: 5,
      progress: Math.min(5, s.weeklyBosses),
      completed: s.weeklyBosses >= 5,
      can_claim: s.weeklyBosses >= 5 && !s.claimedQuestIds.includes(202),
      claimed: s.claimedQuestIds.includes(202),
      period_start: week,
      reward_xp: 650,
      reward_currency: 160,
      reward_battlepass_xp: 400,
      reward_item_id: null
    }
  ];

  const chains: QuestChainState[] = [
    {
      chain: {
        id: 1,
        key: 'chain_novice_path',
        title: 'Yangi jangchi yo‘li',
        description: '3 bosqichli boshlang‘ich sinovni yakunlang va noyob mukofot oling.',
        difficulty: 'easy',
        reward_xp: 500,
        reward_currency: 120,
        reward_item_id: null,
        total_steps: 3
      },
      current_step: s.activeChainKeys['chain_novice_path']?.step ?? 0,
      total_steps: 3,
      started: Boolean(s.activeChainKeys['chain_novice_path']),
      completed: (s.activeChainKeys['chain_novice_path']?.step ?? 0) >= 3,
      step_quest: {
        title: '5 ta boss jangida g‘alaba',
        description: 'Arenada 5 ta bossni yengib keyingi bosqichga o‘ting.',
        category: 'bosses',
        difficulty: 'medium',
        target_json: { value: 5 }
      },
      step_progress: Math.min(5, s.profile.completed.length),
      step_completed: s.profile.completed.length >= 5
    },
    {
      chain: {
        id: 2,
        key: 'chain_boss_hunter',
        title: 'Titanlar ovchisi',
        description: 'Eng og‘ir 3 bosqichli arena zanjiri.',
        difficulty: 'hard',
        reward_xp: 1200,
        reward_currency: 320,
        reward_item_id: 22,
        total_steps: 3
      },
      current_step: s.activeChainKeys['chain_boss_hunter']?.step ?? 0,
      total_steps: 3,
      started: Boolean(s.activeChainKeys['chain_boss_hunter']),
      completed: (s.activeChainKeys['chain_boss_hunter']?.step ?? 0) >= 3,
      step_quest: {
        title: '500 ta push-up marrasi',
        description: 'Umumiy 500 ta push-up bilan zirhni sindiring.',
        category: 'pushups',
        difficulty: 'extreme',
        target_json: { value: 500 }
      },
      step_progress: Math.min(500, s.profile.pushups),
      step_completed: s.profile.pushups >= 500
    }
  ];

  return { daily, weekly, chains };
}

export async function fetchDailyMissions(): Promise<DailyMission[]> {
  if (!configured) {
    const q = buildDemoQuestState();
    return q.daily.map((d) => ({
      id: d.id,
      label: d.title,
      type: d.category === 'bosses' ? 'boss' : 'pushup',
      progress: d.progress,
      target: d.target,
      bonus_xp: d.reward_xp,
      done: d.completed
    }));
  }
  try {
    const qs = await getQuestState();
    return qs.daily.map((d) => ({
      id: d.id,
      label: d.title,
      type: d.category === 'bosses' ? 'boss' : 'pushup',
      progress: d.progress,
      target: d.target,
      bonus_xp: d.reward_xp,
      done: d.completed
    }));
  } catch {
    return [];
  }
}

export async function fetchUserAchievements(): Promise<string[]> {
  if (!configured) return loadDemoState().achievements;
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) return [];
  const { data } = await supabase.from('user_achievements').select('achievement_id').eq('user_id', uid);
  return (data as { achievement_id: string }[] | null)?.map((r) => r.achievement_id) ?? [];
}

export async function getQuestState(): Promise<QuestState> {
  if (!configured) return buildDemoQuestState();
  const { data, error } = await supabase.rpc('get_quest_state');
  if (error) throw new Error(error.message);
  return (data as QuestState) ?? { daily: [], weekly: [], chains: [] };
}

export async function claimQuestReward(
  questId: number,
  periodStart: string
): Promise<{ xp_gained: number; currency_gained: number }> {
  if (!configured) {
    const qs = buildDemoQuestState();
    const q = [...qs.daily, ...qs.weekly].find((x) => x.id === questId);
    if (!q) throw new Error('not_found');
    if (q.claimed) throw new Error('already_claimed');
    if (!q.completed) throw new Error('not_completed');
    mutateDemo((s) => {
      s.claimedQuestIds.push(questId);
      s.profile.xp += q.reward_xp;
      pushDemoLedger(s, q.reward_currency, 'quest', `quest_${questId}_${periodStart}`);
      awardDemoBpXp(s, q.reward_battlepass_xp);
    });
    return { xp_gained: q.reward_xp, currency_gained: q.reward_currency };
  }
  const { data, error } = await supabase.rpc('claim_quest_reward', {
    p_quest_id: questId,
    p_period_start: periodStart
  });
  if (error) throw new Error(error.message);
  return data as { xp_gained: number; currency_gained: number };
}

export async function startQuestChain(chainKey: string): Promise<void> {
  if (!configured) {
    mutateDemo((s) => {
      if (s.activeChainKeys[chainKey]) throw new Error('already_started');
      s.activeChainKeys[chainKey] = { step: 1, progress: 0 };
    });
    return;
  }
  const { error } = await supabase.rpc('start_quest_chain', { p_chain_key: chainKey });
  if (error) throw new Error(error.message);
}
