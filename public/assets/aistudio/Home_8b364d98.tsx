import { useEffect, useState } from 'react';
import type { Profile, Page } from '../App';
import { getLevelInfo, getRank, BOSSES } from '../levels';
import { fetchDailyMissions, fetchUserAchievements, type DailyMission } from '../lib/data';
import { ACHIEVEMENTS } from '../achievements';
import { CurrencyIcon } from '../components/CurrencyIcon';
import type { Wallet } from '../lib/wallet';
import { useT } from '../i18n';
import { claimDailyBonus } from '../lib/referral';
import { useToast } from '../components/Toast';
import {
  SparklesIcon,
  TrophyIcon,
  BadgeIcon,
  PushupIcon,
  BossIcon,
  AwardIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ActivityIcon,
  ShieldIcon,
  SwordIcon,
  ClockIcon
} from '../components/Icons';

interface Props {
  profile: Profile;
  onNavigate: (p: Page) => void;
  wallet: Wallet | null;
}

export function Home({ profile, onNavigate, wallet }: Props) {
  const { t } = useT();
  const toast = useToast();
  const info = getLevelInfo(profile.xp);
  const rank = getRank(info.level);
  const [missions, setMissions] = useState<DailyMission[]>([]);
  const [achIds, setAchIds] = useState<string[]>([]);
  const [bonusBusy, setBonusBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const bonusAvailable = profile.last_bonus_date !== today;

  async function handleClaimBonus() {
    setBonusBusy(true);
    try {
      const res = await claimDailyBonus();
      toast(`+${res.reward} YADRO kunlik bonus!`, 'success', '💎');
      toast(`Seriya: ${res.streak} kun`, 'success', '🔥');
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === 'already_claimed') toast('Bugungi bonus allaqachon olingan', 'error');
      else toast(msg, 'error');
    } finally {
      setBonusBusy(false);
    }
  }

  useEffect(() => {
    fetchDailyMissions().then(setMissions);
    fetchUserAchievements().then(setAchIds);
  }, [profile]);

  const nextBoss = BOSSES.find((b) => !profile.completed.includes(b.id) && info.level >= b.unlockLevel) ?? null;
  const bossWins = profile.completed.length;

  return (
    <div className="page grain">
      <div className="hero mb-24">
        <div className="hero-content">
          <div className="hero-kicker">
            <SparklesIcon size={14} className="text-orange" /> {t('brand.slogan')}
          </div>
          <h1 className="hero-name">
            {t('home.greeting')},<br />
            {profile.full_name.split(' ')[0]}
          </h1>

          <div className="mt-4" style={{ maxWidth: 460 }}>
            <div className="xp-meta mb-2">
              <span>
                <ShieldIcon size={14} className="mr-1 text-orange-soft" />
                {rank.title} · <b>{info.level} DARADA</b>
              </span>
              <span className="xp-pct">
                {Math.round(info.progress)}%
              </span>
            </div>
            <div className="xpbar-lg">
              <div className="xpbar-fill" style={{ width: `${info.progress}%` }} />
            </div>
            <div className="xp-meta mt-1 tiny text-dim">
              <span>{info.current.toLocaleString()} XP</span>
              <span>{info.needed.toLocaleString()} XP GACHA</span>
            </div>
          </div>

          <div className="action-row mt-6">
            <div className="streak-pill">
              <span className="flame">🔥</span>
              <div className="col gap-0">
                <span className="tiny text-dim font-bold uppercase letter-spacing-1">{t('home.streak')}</span>
                <span className="font-bold text-orange">{profile.streak} {t('home.day')}</span>
              </div>
            </div>

            <div className="flex gap-2">
              {bonusAvailable ? (
                <button className="btn btn-primary btn-sm rounded-full px-6" disabled={bonusBusy} onClick={handleClaimBonus}>
                  {bonusBusy ? <ClockIcon size={16} className="animate-spin" /> : <AwardIcon size={16} />}
                  {t('home.claim')}
                </button>
              ) : (
                <div className="streak-pill" style={{ background: 'rgba(74,222,128,0.1)' }}>
                  <CheckCircleIcon size={18} className="text-green" />
                  <span className="small font-bold text-green">{t('home.claimedToday')}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Stats Grid */}
      <div className="grid grid-4 mb-24">
        <div className="stat-tile">
          <div className="st-icon"><ActivityIcon size={20} /></div>
          <span className="st-label">{t('home.xp')}</span>
          <span className="st-value">{profile.xp.toLocaleString()}</span>
        </div>
        <div className="stat-tile gold">
          <div className="st-icon"><CurrencyIcon size={20} /></div>
          <span className="st-label">YADRO</span>
          <span className="st-value" style={{ color: 'var(--gold)' }}>{wallet?.balance ?? 0}</span>
        </div>
        <div className="stat-tile green">
          <div className="st-icon"><PushupIcon size={20} /></div>
          <span className="st-label">{t('home.pushups')}</span>
          <span className="st-value">{profile.pushups.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <div className="st-icon"><TrophyIcon size={20} /></div>
          <span className="st-label">{t('home.bossWins')}</span>
          <span className="st-value">{bossWins}</span>
        </div>
      </div>

      {/* Next Boss Highlight */}
      <div className="section-label mb-12">
        <SwordIcon size={14} className="text-red" /> {t('home.nextBoss')}
      </div>

      <div className="hero-raid mb-24">
        <div className="raid-art">
          {nextBoss ? (
            <div className="boss-emoji">{nextBoss.emoji}</div>
          ) : (
            <div className="boss-emoji">🐉</div>
          )}
          <div style={{ position: 'absolute', bottom: 12, right: 12 }}>
            <div className="boss-emblem" style={{ width: 64, height: 64 }}>
              <div className="emblem-inner" style={{ fontSize: 32 }}>⚔️</div>
            </div>
          </div>
        </div>

        <div className="raid-body">
          {nextBoss ? (
            <>
              <h2 className="raid-name">{nextBoss.name}</h2>
              <p className="raid-lore">{nextBoss.lore}</p>

              <div className="raid-stats">
                <span className="badge badge-muted">HP {nextBoss.hp}</span>
                <span className="badge badge-orange">+{nextBoss.xp} XP</span>
              </div>

              <div className="raid-actions">
                <button className="btn btn-primary btn-block px-8" onClick={() => onNavigate('battles')}>
                  {t('home.startBattle')} <ChevronRightIcon size={18} className="ml-2" />
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className="raid-name">AFSONA TUGAI</h2>
              <p className="raid-lore">{t('home.allBosses')}</p>
              <button className="btn btn-ghost btn-block" onClick={() => onNavigate('battles')}>
                {t('home.viewAll')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Missions & Achievements */}
      <div className="grid grid-2 mb-24">
        <div className="section-panel">
          <div className="card-title">
            <BadgeIcon size={18} className="text-orange" /> {t('home.dailyMissions')}
          </div>
          <div className="col gap-3">
            {missions.length === 0 && <div className="text-dim small py-4">{t('home.loading')}...</div>}
            {missions.slice(0, 3).map((m) => (
              <div key={m.id} className={`mission-row ${m.done ? 'done' : ''}`}>
                <div className="mr-icon">
                  {m.type === 'boss' ? <BossIcon size={20} /> : <PushupIcon size={20} />}
                </div>
                <div className="mr-body">
                  <div className="mr-title truncate">{m.label}</div>
                  <div className="mr-sub">{m.progress} / {m.target} · +{m.bonus_xp} XP</div>
                  <div className="mr-track">
                    <div className="mr-fill" style={{ width: `${(m.progress / m.target) * 100}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button className="btn btn-ghost btn-block btn-sm mt-6 rounded-full" onClick={() => onNavigate('missions')}>
            {t('home.viewAll')} <ChevronRightIcon size={14} />
          </button>
        </div>

        <div className="section-panel gold-panel">
          <div className="card-title">
            <TrophyIcon size={18} className="text-gold" /> {t('home.achievements')}
            <span className="badge badge-muted ml-auto tiny">{achIds.length}/{ACHIEVEMENTS.length}</span>
          </div>
          <div className="ach-grid grid grid-cols-3 gap-3">
            {ACHIEVEMENTS.slice(0, 6).map((a) => (
              <div key={a.id} className={`ach-tile ${achIds.includes(a.id) ? '' : 'locked'}`}>
                <div className="ach-emoji">{a.emoji}</div>
                <div className="ach-title">{a.title}</div>
              </div>
            ))}
          </div>
          <button className="btn btn-ghost btn-block btn-sm mt-6 rounded-full" onClick={() => onNavigate('achievements')}>
            {t('home.viewAll')} <ChevronRightIcon size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

