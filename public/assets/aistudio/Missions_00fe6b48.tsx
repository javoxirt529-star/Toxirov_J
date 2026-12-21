import { useEffect, useState, type ComponentType, createElement } from 'react';
import type { Profile } from '../App';
import {
  getQuestState,
  claimQuestReward,
  startQuestChain,
  type QuestState,
  type QuestWithProgress,
  type QuestChainState
} from '../lib/data';
import { useT } from '../i18n';
import { useToast } from '../components/Toast';
import {
  CategoryPushupsIcon,
  CategoryBossesIcon,
  CategoryStreakIcon,
  CategoryDuelIcon,
  CategorySocialIcon,
  CategorySpecialIcon,
  ChainIcon,
  getDifficultyColor,
  getDifficultyLabel,
  ClockIcon,
  MissionsIcon
} from '../components/Icons';

interface Props {
  profile: Profile;
}

type QuestTab = 'daily' | 'weekly' | 'chains';

type IconComponent = ComponentType<{ size?: number | string; className?: string; 'aria-hidden'?: boolean }>;

const CATEGORY_ICONS: Record<string, IconComponent> = {
  pushups: CategoryPushupsIcon as unknown as IconComponent,
  bosses: CategoryBossesIcon as unknown as IconComponent,
  streak: CategoryStreakIcon as unknown as IconComponent,
  duel: CategoryDuelIcon as unknown as IconComponent,
  social: CategorySocialIcon as unknown as IconComponent,
  special: CategorySpecialIcon as unknown as IconComponent
};

const getCategoryIcon = (category: string): IconComponent => CATEGORY_ICONS[category] ?? CategoryPushupsIcon;

export function Missions({ profile: _profile }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [state, setState] = useState<QuestState | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<QuestTab>('daily');
  const [claiming, setClaiming] = useState<string | null>(null);
  const [startingChain, setStartingChain] = useState<string | null>(null);

  useEffect(() => {
    loadQuestState();
  }, []);

  async function loadQuestState() {
    setLoading(true);
    try {
      const data = await getQuestState();
      setState(data);
    } catch (e) {
      toast(t('common.error') || 'Failed to load quests', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleClaim(quest: QuestWithProgress) {
    const key = `claim-${quest.id}-${quest.type}`;
    if (claiming === key) return;
    setClaiming(key);
    try {
      const periodStart = quest.type === 'daily' ? getTodayString() : getWeekStartString();
      const res = await claimQuestReward(quest.id, periodStart);
      toast(`+${res.xp_gained} XP, +${res.currency_gained} YADRO`, 'success', '🎁');
      await loadQuestState();
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === 'already_claimed') toast(t('missions.alreadyClaimed') || 'Already claimed', 'error');
      else if (msg === 'not_completed') toast(t('missions.notCompleted') || 'Not completed yet', 'error');
      else toast(msg, 'error');
    } finally {
      setClaiming(null);
    }
  }

  async function handleStartChain(chainKey: string) {
    if (startingChain === chainKey) return;
    setStartingChain(chainKey);
    try {
      await startQuestChain(chainKey);
      toast(t('missions.chainStarted') || 'Quest chain started!', 'success', '🎯');
      await loadQuestState();
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === 'already_started') toast(t('missions.alreadyStarted') || 'Already started', 'error');
      else if (msg === 'already_completed') toast(t('missions.alreadyCompleted') || 'Already completed', 'error');
      else toast(msg, 'error');
    } finally {
      setStartingChain(null);
    }
  }

  function getTodayString() {
    return new Date().toISOString().slice(0, 10);
  }

  function getWeekStartString() {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    return monday.toISOString().slice(0, 10);
  }

  function formatDate(d: string) {
    return new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }

  if (loading) {
    return (
      <div className="page grain">
        <div className="page-head mb-24">
          <div className="page-title">
            <MissionsIcon size={28} className="mr-2 text-orange" />
            {t('missions.title')}
          </div>
          <div className="page-sub">{t('missions.subtitle')}</div>
        </div>
        <div className="section-panel text-center" style={{ padding: 60 }}>
          <ClockIcon size={44} className="mb-4 animate-spin text-orange" />
          <div className="text-dim font-bold uppercase letter-spacing-1">{t('common.loading')}</div>
        </div>
      </div>
    );
  }

  const dailyQuests = state?.daily ?? [];
  const weeklyQuests = state?.weekly ?? [];
  const chains = state?.chains ?? [];

  const completedDaily = dailyQuests.filter(q => q.completed).length;
  const totalDaily = dailyQuests.length;
  const completedWeekly = weeklyQuests.filter(q => q.completed).length;
  const totalWeekly = weeklyQuests.length;

  return (
    <div className="page grain">
      <div className="page-head mb-24">
        <div className="page-title">
          <MissionsIcon size={28} className="mr-2 text-orange" />
          {t('missions.title')}
        </div>
        <div className="page-sub">{t('missions.subtitle')}</div>
      </div>

      {/* Tab Navigation */}
      <div className="tabs-premium mb-24">
        <button
          className={`tab ${activeTab === 'daily' ? 'active' : ''}`}
          onClick={() => setActiveTab('daily')}
        >
          {t('missions.dailyTab') || 'Daily'} <span className="badge ml-1 tiny">{completedDaily}/{totalDaily}</span>
        </button>
        <button
          className={`tab ${activeTab === 'weekly' ? 'active' : ''}`}
          onClick={() => setActiveTab('weekly')}
        >
          {t('missions.weeklyTab') || 'Weekly'} <span className="badge ml-1 tiny">{completedWeekly}/{totalWeekly}</span>
        </button>
        <button
          className={`tab ${activeTab === 'chains' ? 'active' : ''}`}
          onClick={() => setActiveTab('chains')}
        >
          <ChainIcon size={14} className="mr-1" />
          {t('missions.chainsTab') || 'Chains'} <span className="badge ml-1 tiny">{chains.length}</span>
        </button>
      </div>

      {/* Daily Quests Tab */}
      {activeTab === 'daily' && (
        <div className="col gap-3">
          {dailyQuests.length === 0 ? (
            <div className="section-panel text-center text-dim font-bold py-12">
              {t('missions.empty') || 'No daily quests available'}
            </div>
          ) : (
            dailyQuests.map((q) => (
              <QuestCard
                key={q.id}
                quest={q}
                onClaim={handleClaim}
                claiming={claiming === `claim-${q.id}-daily`}
                t={t}
                periodLabel={t('missions.today') || 'Today'}
              />
            ))
          )}
        </div>
      )}

      {/* Weekly Quests Tab */}
      {activeTab === 'weekly' && (
        <div className="col gap-3">
          {weeklyQuests.length === 0 ? (
            <div className="section-panel text-center text-dim font-bold py-12">
              {t('missions.empty') || 'No weekly quests available'}
            </div>
          ) : (
            weeklyQuests.map((q) => (
              <QuestCard
                key={q.id}
                quest={q}
                onClaim={handleClaim}
                claiming={claiming === `claim-${q.id}-weekly`}
                t={t}
                periodLabel={`${t('missions.weekOf') || 'Week of'} ${formatDate(getWeekStartString())}`}
              />
            ))
          )}
        </div>
      )}

      {/* Quest Chains Tab */}
      {activeTab === 'chains' && (
        <div className="col gap-4">
          {chains.length === 0 ? (
            <div className="section-panel text-center text-dim font-bold py-12">
              {t('missions.noChains') || 'No active quest chains. Complete daily/weekly quests to unlock chains!'}
            </div>
          ) : (
            chains.map((chainState) => (
              <QuestChainCard
                key={chainState.chain.id}
                chainState={chainState}
                onStart={handleStartChain}
                starting={startingChain === chainState.chain.key}
                t={t}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

interface QuestCardProps {
  quest: QuestWithProgress;
  onClaim: (q: QuestWithProgress) => void;
  claiming: boolean;
  t: (key: string) => string;
  periodLabel: string;
}

function QuestCard({ quest, onClaim, claiming, t, periodLabel }: QuestCardProps) {
  const progressPct = quest.target > 0 ? Math.min(100, (quest.progress / quest.target) * 100) : 0;
  const isCompleted = quest.completed;
  const canClaim = quest.can_claim;
  const isClaimed = quest.claimed;

  const rewardParts = [];
  if (quest.reward_xp > 0) rewardParts.push(`+${quest.reward_xp} XP`);
  if (quest.reward_currency > 0) rewardParts.push(`+${quest.reward_currency} YADRO`);
  if (quest.reward_battlepass_xp > 0) rewardParts.push(`+${quest.reward_battlepass_xp} BP XP`);
  if (quest.reward_item_id) rewardParts.push(t('missions.itemReward') || 'Item');

  return (
    <div className={`quest-card ${isCompleted ? 'completed' : ''} ${isClaimed ? 'claimed' : ''}`}>
      <div className="row between start">
        <div className="row" style={{ gap: 12, flex: 1, minWidth: 0 }}>
          <span className="quest-icon" style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--orange)' }}>
            {createElement(getCategoryIcon(quest.category), { size: 26 })}
          </span>
          <div style={{ minWidth: 0 }}>
            <div className="row between center" style={{ gap: 8, marginBottom: 4 }}>
              <div className="quest-title" style={{ fontWeight: 700, fontSize: 15 }}>{quest.title}</div>
              <span className="difficulty-badge" style={{
                background: getDifficultyColor(quest.difficulty) + '22',
                color: getDifficultyColor(quest.difficulty),
                borderColor: getDifficultyColor(quest.difficulty) + '66'
              }}>
                {getDifficultyLabel(quest.difficulty)}
              </span>
            </div>
            <div className="text-dim small" style={{ marginBottom: 6 }}>{quest.description}</div>
            <div className="row between center small text-dim">
              <span>{periodLabel}</span>
              <span>{rewardParts.join(' · ')}</span>
            </div>
          </div>
        </div>

        <div className="quest-progress-col" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, minWidth: 100 }}>
          <div className="progress-container" style={{ width: '100%', minWidth: 80 }}>
            <div className="progress" style={{ height: 8 }}>
              <div className="progress-fill" style={{
                width: `${progressPct}%`,
                background: isCompleted ? 'var(--green)' : 'var(--orange)'
              }} />
            </div>
            <div className="row between center small text-dim" style={{ marginTop: 4 }}>
              <span>{quest.progress} / {quest.target}</span>
              <span>{Math.round(progressPct)}%</span>
            </div>
          </div>

          {isClaimed ? (
            <span className="badge badge-green">{t('missions.claimed') || 'Claimed ✓'}</span>
          ) : canClaim ? (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => onClaim(quest)}
              disabled={claiming}
            >
              {claiming ? '...' : t('missions.claim') || 'Claim'}
            </button>
          ) : isCompleted ? (
            <span className="badge badge-muted">{t('missions.complete') || 'Complete'}</span>
          ) : (
            <span className="badge badge-muted small">{t('missions.inProgress') || 'In progress'}</span>
          )}
        </div>
      </div>
    </div>
  );
}

interface QuestChainCardProps {
  chainState: QuestChainState;
  onStart: (key: string) => void;
  starting: boolean;
  t: (key: string) => string;
}

function QuestChainCard({ chainState, onStart, starting, t }: QuestChainCardProps) {
  const { chain, current_step, step_quest, step_progress, step_completed } = chainState;
  const totalSteps = 5;
  const chainProgressPct = Math.min(100, (current_step / totalSteps) * 100);
  const isCompleted = chainProgressPct >= 100;

  const chainRewardParts = [];
  if (chain.reward_xp > 0) chainRewardParts.push(`+${chain.reward_xp} XP`);
  if (chain.reward_currency > 0) chainRewardParts.push(`+${chain.reward_currency} YADRO`);
  if (chain.reward_item_id) chainRewardParts.push(t('missions.itemReward') || 'Item');

  return (
    <div className={`quest-chain-card ${isCompleted ? 'completed' : ''}`}>
      {/* Chain Header */}
      <div className="chain-header">
        <div className="row center" style={{ gap: 12, flex: 1, minWidth: 0 }}>
          <div className="chain-icon" style={{
            width: 48, height: 48, borderRadius: 12,
            background: 'linear-gradient(135deg, var(--orange), var(--gold))',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}><ChainIcon size={24} /></div>
          <div style={{ minWidth: 0 }}>
            <div className="row between center" style={{ gap: 8, marginBottom: 4 }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>{chain.title}</div>
              <span className="difficulty-badge" style={{
                background: getDifficultyColor(chain.difficulty) + '22',
                color: getDifficultyColor(chain.difficulty),
                borderColor: getDifficultyColor(chain.difficulty) + '66'
              }}>
                {getDifficultyLabel(chain.difficulty)}
              </span>
            </div>
            <div className="text-dim small">{chain.description}</div>
          </div>
        </div>

        <div style={{ textAlign: 'right', minWidth: 120 }}>
          <div className="text-dim small">{t('missions.chainProgress') || 'Progress'}</div>
          <div className="progress" style={{ height: 6, marginTop: 4 }}>
            <div className="progress-fill" style={{
              width: `${chainProgressPct}%`,
              background: isCompleted ? 'var(--green)' : 'linear-gradient(90deg, var(--orange), var(--gold))'
            }} />
          </div>
          <div className="text-dim small" style={{ marginTop: 4 }}>{current_step} / {totalSteps} {t('missions.steps') || 'steps'}</div>
        </div>
      </div>

      {/* Current Step */}
      <div className="chain-current-step" style={{
        marginTop: 12, padding: 12,
        background: 'var(--card-bg)', borderRadius: 10, border: '1px solid var(--border)'
      }}>
        <div className="row between center small text-dim" style={{ marginBottom: 8 }}>
          <span>{t('missions.currentStep') || 'Current Step'}: #{current_step}</span>
          <span className="difficulty-badge" style={{
            background: getDifficultyColor(step_quest.difficulty) + '22',
            color: getDifficultyColor(step_quest.difficulty),
            borderColor: getDifficultyColor(step_quest.difficulty) + '66'
          }}>
            {getDifficultyLabel(step_quest.difficulty)}
          </span>
        </div>
        <div className="row between start" style={{ gap: 12 }}>
          <div className="row" style={{ gap: 10, flex: 1, minWidth: 0 }}>
            <span style={{ width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--orange)' }}>
              {createElement(getCategoryIcon(step_quest.category), { size: 22 })}
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>{step_quest.title}</div>
              <div className="text-dim small">{step_quest.description}</div>
            </div>
          </div>
          <div style={{ textAlign: 'right', minWidth: 100 }}>
            <div className="progress" style={{ height: 6, marginBottom: 4 }}>
              <div className="progress-fill" style={{
                width: `${Math.min(100, (step_progress / (step_quest.target_json?.value || 1)) * 100)}%`,
                background: step_completed ? 'var(--green)' : 'var(--orange)'
              }} />
            </div>
            <div className="row between center small text-dim">
              <span>{step_progress} / {step_quest.target_json?.value || 0}</span>
              {step_completed && <span className="badge badge-green tiny">{t('missions.done') || 'Done'}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Chain Rewards */}
      <div className="chain-rewards" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <div className="row between center">
          <span className="text-dim small">{t('missions.chainRewards') || 'Completion Rewards:'}</span>
          <span style={{ fontWeight: 600 }}>{chainRewardParts.join(' + ')}</span>
        </div>
      </div>

      {/* Action Button */}
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
        {isCompleted ? (
          <span className="badge badge-green">{t('missions.chainCompleted') || 'Chain Completed ✓'}</span>
        ) : (
          <button
            className="btn btn-primary btn-sm"
            onClick={() => onStart(chain.key)}
            disabled={starting}
          >
            {starting ? '...' : t('missions.startChain') || 'Start Chain'}
          </button>
        )}
      </div>
    </div>
  );
}

// Helper functions (defined outside component for performance)
// getCategoryIcon, getDifficultyIcon, getDifficultyColor, getDifficultyLabel
// are re-exported from ../components/Icons and used via the icon maps above.