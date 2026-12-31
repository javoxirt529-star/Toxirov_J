import { useCallback, useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { supabase, configured } from './lib/supabase';
import {
  loadDemoState,
  mutateDemo,
  signInDemoWithEmail,
  clearDemoWelcomePending,
  isOwnerEmail
} from './lib/demoStore';
import { claimWelcomeBonus, fetchWallet, type Wallet } from './lib/wallet';
import { syncPending } from './lib/offline';
import { isOnboardingSeen, markOnboardingSeen } from './lib/settings';
import { playBonusClaim } from './lib/sound';
import { WELCOME_BONUS_YADRO, getLevelInfo, getRank } from './levels';
import { decodeLinkChallenge, type LinkChallengePayload } from './lib/viralFeatures';
import { RankUpOverlay } from './components/RankUpOverlay';
import { SpecialArenaModal } from './components/SurvivalModeModal';
import { Auth } from './Auth';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
import { BrandCrest } from './components/BrandCrest';
import { CurrencyIcon } from './components/CurrencyIcon';
import { AvatarCircle } from './components/AvatarCircle';
import { OfflineBanner } from './components/OfflineBanner';
import { InstallPrompt } from './components/InstallPrompt';
import { Onboarding } from './components/Onboarding';
import { useT } from './i18n';
import { Home } from './pages/Home';
import { Battles } from './pages/Battles';
import { Ranking } from './pages/Ranking';
import { Duels } from './pages/Duels';
import { Shop } from './pages/Shop';
import { BattlePass } from './pages/BattlePass';
import { DailyRewards } from './pages/DailyRewards';
import { Missions } from './pages/Missions';
import { Achievements } from './pages/Achievements';
import { Profile as ProfilePage } from './pages/Profile';
import { Admin } from './pages/Admin';
import { Clans } from './pages/Clans';

export type Page =
  | 'home'
  | 'battles'
  | 'ranking'
  | 'duels'
  | 'clans'
  | 'shop'
  | 'battlepass'
  | 'dailyrewards'
  | 'missions'
  | 'achievements'
  | 'profile'
  | 'admin';

export interface Profile {
  id: string;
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
  avatar_id?: string | null;
  country?: string | null;
  city?: string | null;
  is_test?: boolean;
}

export default function App() {
  const { t } = useT();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [page, setPage] = useState<Page>('home');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showWelcomeBonus, setShowWelcomeBonus] = useState(false);
  const [floatGain, setFloatGain] = useState<{ id: number; amount: number } | null>(null);
  const [launchBossId, setLaunchBossId] = useState<number | null>(null);
  const [rankUpBanner, setRankUpBanner] = useState<{ level: number; previousTier: string } | null>(null);
  const [incomingChallenge, setIncomingChallenge] = useState<LinkChallengePayload | null>(null);
  const [activeChallengeFight, setActiveChallengeFight] = useState<LinkChallengePayload | null>(null);

  const isAdmin = Boolean(profile?.is_admin) && isOwnerEmail(userEmail);

  // #6 Read incoming ?challenge=... URL parameter once on mount
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('challenge');
      const decoded = decodeLinkChallenge(raw);
      if (decoded) setIncomingChallenge(decoded);
    } catch {
      // ignore invalid URL
    }
  }, []);

  // #7 Detect rank promotion (e.g. V → VI) and show full-screen Rank-Up overlay
  useEffect(() => {
    if (!profile) return;
    const lvl = getLevelInfo(profile.xp).level;
    const rank = getRank(lvl);
    const key = `pl_last_seen_tier_${profile.id}`;
    try {
      const prev = localStorage.getItem(key);
      if (!prev) {
        localStorage.setItem(key, rank.tier);
      } else if (prev !== rank.tier) {
        localStorage.setItem(key, rank.tier);
        setRankUpBanner({ level: lvl, previousTier: prev });
      }
    } catch {
      // ignore storage errors
    }
  }, [profile?.id, profile?.xp]);

  const loadUser = useCallback(async () => {
    if (!configured) {
      const s = loadDemoState();
      if (s.signedIn) {
        setProfile({ ...s.profile });
        setUserEmail(s.profile.email);
        setWallet({
          user_id: s.profile.id,
          balance: s.balance,
          total_earned: s.totalEarned
        });
        if (s.welcomeBonusPending) {
          setShowWelcomeBonus(true);
        }
      } else {
        setProfile(null);
        setUserEmail(null);
        setWallet(null);
      }
      setLoading(false);
      return;
    }

    try {
      const { data: sess } = await supabase.auth.getSession();
      const uid = sess.session?.user?.id;
      const email = sess.session?.user?.email ?? null;
      if (!uid) {
        setProfile(null);
        setUserEmail(null);
        setWallet(null);
        setLoading(false);
        return;
      }

      const [{ data: prof }, wal] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
        fetchWallet(uid)
      ]);
      if (prof) {
        const localAv = localStorage.getItem(`pl_avatar_${uid}`);
        const merged = { ...(prof as Profile), avatar_id: (prof as Profile).avatar_id || localAv || 'cinder' };
        setProfile(merged);
        setUserEmail(email);
        setWallet(wal);
        const bonusKey = `pl_welcome_seen_${uid}`;
        if (!wal?.welcome_bonus_claimed && !localStorage.getItem(bonusKey)) {
          const bonusRes = await claimWelcomeBonus();
          if (bonusRes?.awarded) {
            localStorage.setItem(bonusKey, '1');
            const refreshedWallet = await fetchWallet(uid);
            setWallet(refreshedWallet ?? wal);
            setShowWelcomeBonus(true);
          } else if (bonusRes) {
            localStorage.setItem(bonusKey, '1');
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
    if (configured) {
      syncPending();
      const { data } = supabase.auth.onAuthStateChange(() => {
        loadUser();
      });
      return () => data.subscription.unsubscribe();
    }
  }, [loadUser]);

  // Keep body data-state accurate for automated inspection
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.dataset.state = loading ? 'loading' : profile ? 'playing' : 'title';
  }, [loading, profile]);

  // Guard: never stay on admin page if not the verified owner
  useEffect(() => {
    if (page === 'admin' && !isAdmin) setPage('home');
  }, [page, isAdmin]);

  const onCurrencyGain = useCallback((amount: number) => {
    if (amount <= 0) return;
    const id = Date.now();
    setFloatGain({ id, amount });
    window.setTimeout(() => {
      setFloatGain((prev) => (prev?.id === id ? null : prev));
    }, 1500);
  }, []);

  const handleDemoStart = useCallback(
    (email: string, fullName?: string, location?: { country?: string | null; city?: string | null }) => {
      const { bonusAwarded } = signInDemoWithEmail(email, fullName, location);
      loadUser();
      if (bonusAwarded > 0) {
        setShowWelcomeBonus(true);
        playBonusClaim();
        onCurrencyGain(bonusAwarded);
      } else if (!isOnboardingSeen()) {
        setShowOnboarding(true);
      }
    },
    [loadUser, onCurrencyGain]
  );

  const closeWelcomeBonus = useCallback(() => {
    setShowWelcomeBonus(false);
    if (!configured) clearDemoWelcomePending();
    markOnboardingSeen();
  }, []);

  const handleSignOut = useCallback(async () => {
    if (!configured) {
      mutateDemo((s) => {
        s.signedIn = false;
      });
      setProfile(null);
      setUserEmail(null);
      setWallet(null);
      setShowWelcomeBonus(false);
      setPage('home');
      return;
    }
    await supabase.auth.signOut();
    setProfile(null);
    setUserEmail(null);
    setWallet(null);
    setShowWelcomeBonus(false);
    setPage('home');
  }, []);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#09090B] flex flex-col items-center justify-center gap-4 px-4">
        <BrandCrest size={48} />
        <div className="font-mono text-xs uppercase tracking-[0.22em] text-[#9398A6]">
          {t('common.loading')}
        </div>
      </div>
    );
  }

  if (!profile) {
    return <Auth onDemoStart={handleDemoStart} />;
  }

  const navigate = (next: Page) => {
    if (next === 'admin' && !isAdmin) return;
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="min-h-dvh bg-[#09090B] text-[#F5F2EB] flex overflow-x-clip">
      <Sidebar page={page} onNavigate={navigate} isAdmin={isAdmin} wallet={wallet} profile={profile} />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Header */}
        <header className="lg:hidden sticky top-0 z-30 pt-[var(--safe-top)] bg-[#0D0E12]/95 border-b border-white/[0.07] backdrop-blur-sm">
          <div className="h-14 pl-[max(0.75rem,var(--safe-left))] pr-[max(0.75rem,var(--safe-right))] sm:px-4 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center gap-2 min-w-0 min-h-[44px]"
            >
              <BrandCrest size={26} />
              <span className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wide text-[#F5F2EB] leading-none truncate">
                Pushup Legends
              </span>
            </button>
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-[#14161D] border border-white/[0.08] font-mono text-xs font-bold tabular-nums">
                <CurrencyIcon size={14} />
                {(wallet?.balance ?? 0).toLocaleString()}
              </div>
              <button
                type="button"
                onClick={() => navigate('profile')}
                aria-label={t('nav.profile')}
                className="rounded-full focus:outline-none cursor-pointer"
              >
                <AvatarCircle avatarId={profile.avatar_id} size="sm" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto pl-[max(0.75rem,var(--safe-left))] pr-[max(0.75rem,var(--safe-right))] sm:px-6 lg:px-10 py-4 sm:py-6 pb-[calc(5.25rem+var(--safe-bottom))] lg:pb-10">
          <OfflineBanner />
          <InstallPrompt />

          {page === 'home' && (
            <Home
              profile={profile}
              onNavigate={navigate}
              wallet={wallet}
              refresh={loadUser}
              onStartRevenge={(bossId) => {
                setLaunchBossId(bossId);
                navigate('battles');
              }}
            />
          )}
          {page === 'battles' && (
            <Battles
              profile={profile}
              isAdmin={isAdmin}
              refresh={loadUser}
              onCurrencyGain={onCurrencyGain}
              initialBossId={launchBossId}
              onClearInitialBoss={() => setLaunchBossId(null)}
            />
          )}
          {page === 'ranking' && <Ranking profile={profile} />}
          {page === 'duels' && <Duels profile={profile} wallet={wallet} refresh={loadUser} onCurrencyGain={onCurrencyGain} />}
          {page === 'clans' && <Clans profile={profile} />}
          {page === 'shop' && <Shop wallet={wallet} refresh={loadUser} onCurrencyGain={onCurrencyGain} />}
          {page === 'battlepass' && <BattlePass profile={profile} wallet={wallet} refresh={loadUser} />}
          {page === 'dailyrewards' && <DailyRewards refresh={loadUser} />}
          {page === 'missions' && <Missions profile={profile} refresh={loadUser} />}
          {page === 'achievements' && <Achievements profile={profile} />}
          {page === 'profile' && (
            <ProfilePage
              profile={profile}
              wallet={wallet}
              userEmail={userEmail}
              isAdmin={isAdmin}
              onOpenAdmin={() => navigate('admin')}
              refresh={loadUser}
              onSignOut={handleSignOut}
            />
          )}
          {page === 'admin' && isAdmin && <Admin />}
        </main>
      </div>

      <BottomNav page={page} onNavigate={navigate} isAdmin={isAdmin} />

      {/* Floating YADRO gain indicator */}
      {floatGain && (
        <div
          key={floatGain.id}
          className="pointer-events-none fixed bottom-24 lg:bottom-8 right-6 z-[110] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#191610] border border-[#EAB308]/50 font-mono text-base font-bold text-[#FDE047] shadow-2xl animate-float-up tabular-nums"
        >
          <CurrencyIcon size={18} />+{floatGain.amount} YADRO
        </div>
      )}

      {/* First-login +25 YADRO Welcome Bonus Modal */}
      {showWelcomeBonus && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#111318] border border-[#EAB308]/45 p-6 sm:p-7 text-center shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#EAB308]/15 border border-[#EAB308]/40 flex items-center justify-center mb-4">
              <Gift className="w-8 h-8 text-[#FDE047]" />
            </div>
            <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#EAB308]">
              {t('welcome.kicker')}
            </div>
            <h2 className="font-display text-5xl font-extrabold uppercase text-[#F5F2EB] mt-1 leading-none">
              +{WELCOME_BONUS_YADRO} YADRO
            </h2>
            <p className="text-sm text-[#9398A6] mt-3 leading-relaxed">
              {t('welcome.desc')}
            </p>
            <button
              type="button"
              onClick={() => {
                closeWelcomeBonus();
                navigate('battles');
              }}
              className="mt-6 w-full py-3.5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-display text-2xl font-extrabold uppercase tracking-wide transition-colors cursor-pointer"
            >
              {t('welcome.cta')}
            </button>
          </div>
        </div>
      )}

      {showOnboarding && !showWelcomeBonus && <Onboarding onClose={() => setShowOnboarding(false)} />}

      {/* #7 Global Rank-Up Celebration Overlay */}
      {rankUpBanner && (
        <RankUpOverlay
          level={rankUpBanner.level}
          previousTier={rankUpBanner.previousTier}
          onClose={() => setRankUpBanner(null)}
        />
      )}

      {/* #6 Incoming Link Challenge Banner */}
      {incomingChallenge && !activeChallengeFight && (
        <div
          className="fixed inset-0 z-[125] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIncomingChallenge(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#111318] border border-[#FF5C1A]/60 p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#FF8047]">
              {t('viral.linkChallengeTitle')}
            </div>
            <h2 className="font-display text-4xl font-black uppercase text-[#F5F2EB] leading-none">
              {incomingChallenge.creator}
            </h2>
            <p className="font-mono text-sm text-[#E5E7EB]">
              {incomingChallenge.reps} push-up · {incomingChallenge.timeSec}s
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIncomingChallenge(null)}
                className="flex-1 min-h-[46px] rounded-xl border border-white/15 text-xs font-semibold text-[#C4C8D4] cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveChallengeFight(incomingChallenge);
                  setIncomingChallenge(null);
                  try {
                    const url = new URL(window.location.href);
                    url.searchParams.delete('challenge');
                    window.history.replaceState({}, '', url.pathname + url.search);
                  } catch {
                    // ignore
                  }
                }}
                className="flex-1 min-h-[46px] rounded-xl bg-[#FF5C1A] text-[#09090B] font-display text-xl font-extrabold uppercase cursor-pointer"
              >
                {t('viral.acceptChallenge')}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeChallengeFight && (
        <SpecialArenaModal
          mode="challenge"
          profile={profile}
          refresh={loadUser}
          onCurrencyGain={onCurrencyGain}
          challengeCreator={activeChallengeFight.creator}
          challengeTargetReps={activeChallengeFight.reps}
          challengeTimeSec={activeChallengeFight.timeSec}
          onClose={() => setActiveChallengeFight(null)}
        />
      )}
    </div>
  );
}

