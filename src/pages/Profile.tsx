import { useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  Copy,
  LogOut,
  Save,
  Share2,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Volume2,
  VolumeX,
  Vibrate
} from 'lucide-react';
import type { Profile } from '../App';
import { getLevelInfo } from '../levels';
import { fetchLedger, REASON_LABELS, type LedgerEntry, type Wallet } from '../lib/wallet';
import { getReferralInfo, type ReferralInfo } from '../lib/referral';
import { deleteOwnAccount } from '../lib/account';
import {
  CORE_AVATARS,
  PRO_AVATARS,
  getAvatarById,
  isAvatarUnlocked,
  type AvatarDef
} from '../lib/avatars';
import {
  getSoundEnabled,
  getVibrationEnabled,
  setSoundEnabled,
  setVibrationEnabled
} from '../lib/settings';
import { telegramShareUrl } from '../lib/telegram';
import { supabase, configured } from '../lib/supabase';
import { mutateDemo } from '../lib/demoStore';
import { AvatarCircle } from '../components/AvatarCircle';
import { RankBadge } from '../components/RankBadge';
import { StreakFrameShowcase } from '../components/StreakFrameBadge';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { AvatarPickerModal } from '../components/AvatarPickerModal';
import { AchievementCard } from '../components/AchievementCard';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { getCoachVoiceEnabled, playCoachCue, setCoachVoiceEnabled } from '../lib/coachAudio';
import { useToast } from '../components/Toast';
import { useT } from '../i18n';
import type { Lang } from '../i18n/translations';
import { getTotalBossStars, getWeeklyShieldAvailable, loadYaradorStore } from '../lib/yaradorBoss';
import { BOSSES } from '../levels';
import {
  CENTRAL_ASIA_COUNTRIES,
  formatPlayerLocation,
  getCitiesForCountry
} from '../lib/centralAsia';

interface Props {
  profile: Profile;
  wallet: Wallet | null;
  userEmail?: string | null;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  refresh: () => Promise<void>;
  onSignOut: () => void;
}

export function Profile({ profile, wallet, userEmail, isAdmin, onOpenAdmin, refresh, onSignOut }: Props) {
  const { t, lang, setLang } = useT();
  const toast = useToast();
  const info = getLevelInfo(profile.xp);
  const activeAvatar = getAvatarById(profile.avatar_id);
  const totalStars = getTotalBossStars(profile.id);
  const yaradorStore = loadYaradorStore(profile.id);
  const shieldReady = getWeeklyShieldAvailable(profile.id);

  const [fullName, setFullName] = useState(profile.full_name);
  const [username, setUsername] = useState(profile.username);
  const [country, setCountry] = useState(profile.country ?? '');
  const [city, setCity] = useState(profile.city ?? '');
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(getSoundEnabled());
  const [coachOn, setCoachOn] = useState(getCoachVoiceEnabled());
  const [vibOn, setVibOn] = useState(getVibrationEnabled());
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [ref, setRef] = useState<ReferralInfo>({ code: null, count: 0, can_apply: false });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setFullName(profile.full_name);
    setUsername(profile.username);
    setCountry(profile.country ?? '');
    setCity(profile.city ?? '');
  }, [profile.full_name, profile.username, profile.country, profile.city]);

  useEffect(() => {
    fetchLedger(profile.id, 15).then(setLedger).catch(() => {});
    getReferralInfo().then(setRef).catch(() => {});
  }, [profile.id, wallet?.balance]);

  async function handleSelectAvatar(avatarId: string) {
    const def = getAvatarById(avatarId);
    if (!isAvatarUnlocked(def, info.level, false)) {
      toast(`${t('avatar.unlockAt')} LVL ${def.unlockLevel}`, 'error');
      return;
    }
    if (avatarBusy) return;
    setAvatarBusy(true);
    try {
      if (!configured) {
        mutateDemo((s) => {
          s.profile.avatar_id = def.id;
        });
      } else {
        localStorage.setItem(`pl_avatar_${profile.id}`, def.id);
        const { error } = await supabase.rpc('set_avatar', { p_avatar_id: def.id });
        if (error) {
          // Graceful fallback until phase31 SQL migration is applied
          const { error: updErr } = await supabase
            .from('profiles')
            .update({ avatar_id: def.id })
            .eq('id', profile.id);
          if (updErr && !/column|schema|function/i.test(updErr.message)) {
            throw new Error(updErr.message);
          }
        }
      }
      await refresh();
      toast(t('avatar.saved'), 'success');
    } catch (err) {
      toast((err as Error).message || t('common.error'), 'error');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanUser = username.trim().toLowerCase();
    if (!cleanName || !/^[a-z0-9_]{3,16}$/.test(cleanUser)) {
      toast(t('profile.invalidInput'), 'error');
      return;
    }
    setSaving(true);
    try {
      if (!configured) {
        mutateDemo((s) => {
          s.profile.full_name = cleanName;
          s.profile.username = cleanUser;
          s.profile.country = country || null;
          s.profile.city = city || null;
        });
      } else {
        const { error } = await supabase
          .from('profiles')
          .update({
            full_name: cleanName,
            username: cleanUser,
            country: country || null,
            city: city || null
          })
          .eq('id', profile.id);
        if (error && !/column|schema/i.test(error.message)) throw new Error(error.message);
        if (error) {
          const { error: fallbackErr } = await supabase
            .from('profiles')
            .update({ full_name: cleanName, username: cleanUser })
            .eq('id', profile.id);
          if (fallbackErr) throw new Error(fallbackErr.message);
        }
      }
      await refresh();
      toast(t('profile.saved'), 'success');
    } catch (err) {
      toast((err as Error).message || t('common.error'), 'error');
    } finally {
      setSaving(false);
    }
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  }

  function toggleVib() {
    const next = !vibOn;
    setVibOn(next);
    setVibrationEnabled(next);
  }

  function toggleCoach() {
    const next = !coachOn;
    setCoachOn(next);
    setCoachVoiceEnabled(next);
  }

  function copyReferral() {
    if (!ref.code) return;
    navigator.clipboard?.writeText(ref.code).then(
      () => toast(t('profile.refCopied'), 'success'),
      () => toast(ref.code ?? '', 'success')
    );
  }

  async function handleDelete() {
    if (deleteConfirm.trim().toLowerCase() !== profile.username.toLowerCase()) {
      toast(t('profile.deleteMismatch'), 'error');
      return;
    }
    setDeleting(true);
    try {
      await deleteOwnAccount(deleteConfirm.trim());
      setDeleteOpen(false);
      onSignOut();
    } catch (err) {
      toast((err as Error).message || t('common.error'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  function renderAvatarGrid(list: AvatarDef[]) {
    return (
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-x-2.5 sm:gap-x-3 gap-y-4">
        {list.map((av) => {
          const unlocked = isAvatarUnlocked(av, info.level, false);
          const selected = activeAvatar.id === av.id;
          return (
            <button
              key={av.id}
              type="button"
              disabled={avatarBusy}
              onClick={() => handleSelectAvatar(av.id)}
              className="group flex flex-col items-center gap-1.5 focus:outline-none cursor-pointer disabled:opacity-70"
            >
              <AvatarCircle
                avatar={av}
                size="fluid"
                selected={selected}
                locked={!unlocked}
                unlockLevel={av.unlockLevel}
                className="max-w-[74px] transition-transform duration-150 group-hover:scale-105"
              />
              <span
                className={`text-xs font-semibold text-center leading-tight break-words max-w-full ${
                  selected ? 'text-[#FDE047]' : unlocked ? 'text-[#E5E7EB]' : 'text-[#9398A6]'
                }`}
              >
                {av.name}
              </span>
              {!unlocked && (
                <span className="text-[10px] font-mono text-[#EAB308]/85 -mt-1">
                  LVL {av.unlockLevel}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  const shareUrl = `https://toxirov-j.netlify.app/?ref=${ref.code ?? ''}`;

  return (
    <div className="space-y-6">
      {/* Hero Profile Header with Avatar + Prominent Shareable Rank Showcase */}
      <div className="rounded-2xl sm:rounded-3xl bg-[#0F1322] border border-white/[0.09] p-4 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
          <div className="flex items-center gap-3.5 sm:gap-5 min-w-0">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              aria-label={t('avatar.change')}
              className="shrink-0 group relative cursor-pointer focus:outline-none"
            >
              <AvatarCircle
                avatar={activeAvatar}
                size="xl"
                selected
                streakDays={Math.max(profile.streak, profile.best_streak)}
                className="transition-transform group-hover:scale-105"
              />
            </button>

            <div className="min-w-0 flex-1 space-y-1.5">
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none break-words">
                {profile.full_name}
              </h1>
              <p className="text-[11px] sm:text-sm text-[#9398A6] font-mono leading-snug break-words">
                @{profile.username}
                {formatPlayerLocation(profile.country, profile.city, lang) ? (
                  <span className="block sm:inline"> · {formatPlayerLocation(profile.country, profile.city, lang)}</span>
                ) : null}
                {userEmail ? <span className="block sm:inline"> · {userEmail}</span> : null}
              </p>
              <div className="pt-1 max-w-xs">
                <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-[#FF5C1A] rounded-full transition-all duration-300"
                    style={{ width: `${info.progress}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-[#9398A6] mt-1 tabular-nums">
                  <span>
                    {info.current.toLocaleString()} / {info.needed.toLocaleString()} XP
                  </span>
                  <span className="text-[#FF8047] font-bold">{Math.round(info.progress)}%</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EAB308] hover:bg-[#FACC15] text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {t('avatar.change')}
            </button>
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                <Shield className="w-4 h-4" />
                {t('nav.admin')}
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/12 text-xs font-semibold text-[#C4C8D4] hover:text-[#F5F2EB] hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {t('profile.logout')}
            </button>
          </div>
        </div>

        {/* High-prestige Rank Showcase Card (Instagram / YouTube hook) */}
        <RankBadge level={info.level} variant="showcase" />
      </div>

      {/* Compact Stage 5 Combat Progress Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-4 flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#EAB308]/15 border border-[#EAB308]/35 flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 text-[#FDE047] fill-[#FDE047]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-mono text-[#9398A6] truncate">{t('profile.bossStars')}</div>
            <div className="font-display text-2xl font-extrabold text-[#F5F2EB] tabular-nums leading-tight">
              {totalStars} / {BOSSES.length * 3}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-4 flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#FF5C1A]/15 border border-[#FF5C1A]/35 flex items-center justify-center shrink-0">
            <Swords className="w-5 h-5 text-[#FF8047]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-mono text-[#9398A6] truncate">{t('profile.raidWeekly')}</div>
            <div className="font-display text-2xl font-extrabold text-[#F5F2EB] tabular-nums leading-tight">
              {yaradorStore.raid.playerWeeklyDamage.toLocaleString()} HP
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-4 flex items-center gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              shieldReady
                ? 'bg-[#22C55E]/15 border-[#22C55E]/35 text-[#4ADE80]'
                : 'bg-white/[0.05] border-white/10 text-[#9398A6]'
            }`}
          >
            <Shield className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-mono text-[#9398A6] truncate">{t('profile.shieldLabel')}</div>
            <div
              className={`font-display text-2xl font-extrabold tabular-nums leading-tight ${
                shieldReady ? 'text-[#4ADE80]' : 'text-[#9398A6]'
              }`}
            >
              {shieldReady ? '1 / 1' : '0 / 1'}
            </div>
          </div>
        </div>
      </div>

      {/* #10 90-Day Activity Heatmap & Personal Records */}
      <ActivityHeatmap userId={profile.id} bestStreak={Math.max(profile.streak, profile.best_streak)} />

      {/* #5 100-Day Iron Body Streak Frames */}
      <StreakFrameShowcase bestStreak={Math.max(profile.streak, profile.best_streak)} />

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left column — Avatar Grid (matches reference!) + Personal Info */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-2xl sm:rounded-3xl bg-[#0F1322] border border-white/[0.09] p-4 sm:p-6 space-y-4 sm:space-y-6">
            <div>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-[#F5F2EB] leading-none">
                {t('avatar.title')}
              </h2>
              <p className="text-xs sm:text-sm text-[#9CA3AF] mt-1.5">{t('avatar.subtitle')}</p>
            </div>

            {renderAvatarGrid(CORE_AVATARS)}

            {/* Legends Pro divider section (matches reference image) */}
            <div className="space-y-4 pt-2">
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center gap-2 text-[#FDE047] font-display text-2xl font-bold tracking-wide shrink-0">
                  <Award className="w-5 h-5" />
                  <span>{t('avatar.proSection')}</span>
                </div>
                <div className="flex-1 h-px bg-white/[0.12]" />
              </div>

              {renderAvatarGrid(PRO_AVATARS)}
            </div>

            <p className="text-xs font-mono text-[#9398A6] pt-1">{t('avatar.lockedHint')}</p>
          </section>

          {/* Edit Form */}
          <form
            onSubmit={handleSave}
            className="rounded-2xl bg-[#111318] border border-white/[0.08] p-6 space-y-4"
          >
            <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
              {t('profile.personalInfo')}
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-mono text-[#9398A6]">{t('auth.fullName')}</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB]"
                />
              </label>
              <label className="space-y-1.5 block">
                <span className="text-xs font-mono text-[#9398A6]">{t('auth.username')}</span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none text-sm font-mono text-[#F5F2EB]"
                />
              </label>
              <label className="space-y-1.5 block">
                <span className="text-xs font-mono text-[#9398A6]">{t('location.country')}</span>
                <select
                  value={country}
                  onChange={(e) => {
                    const nextCountry = e.target.value;
                    setCountry(nextCountry);
                    const nextCities = getCitiesForCountry(nextCountry);
                    setCity(nextCities[0] ?? '');
                  }}
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB]"
                >
                  <option value="">{t('location.selectCountry')}</option>
                  {CENTRAL_ASIA_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.names[lang]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 block">
                <span className="text-xs font-mono text-[#9398A6]">{t('location.city')}</span>
                <select
                  value={city}
                  disabled={!country}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB] disabled:opacity-50"
                >
                  <option value="">{t('location.selectCity')}</option>
                  {getCitiesForCountry(country).map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? t('common.saving') : t('common.save')}
            </button>
          </form>

          {/* Achievement Share Card */}
          <AchievementCard profile={profile} wallet={wallet} />
        </div>

        {/* Right column — Settings, Wallet Ledger, Referral, Danger Zone */}
        <div className="lg:col-span-5 space-y-6">
          {/* Preferences */}
          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
              {t('profile.settings')}
            </h2>

            <div className="flex items-center justify-between py-2 border-b border-white/[0.06]">
              <div className="flex items-center gap-3 text-sm text-[#F5F2EB]">
                {soundOn ? <Volume2 className="w-4 h-4 text-[#FF5C1A]" /> : <VolumeX className="w-4 h-4 text-[#6E7382]" />}
                {t('profile.sound')}
              </div>
              <button
                type="button"
                onClick={toggleSound}
                className={`px-3 py-1 rounded-md font-mono text-xs font-bold transition-colors cursor-pointer ${
                  soundOn ? 'bg-[#22C55E]/15 text-[#4ADE80]' : 'bg-white/[0.06] text-[#9398A6]'
                }`}
              >
                {soundOn ? t('common.on') : t('common.off')}
              </button>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-white/[0.06]">
              <div className="flex items-center gap-3 text-sm text-[#F5F2EB]">
                <Vibrate className={`w-4 h-4 ${vibOn ? 'text-[#FF5C1A]' : 'text-[#6E7382]'}`} />
                {t('profile.vibration')}
              </div>
              <button
                type="button"
                onClick={toggleVib}
                className={`px-3 py-1 rounded-md font-mono text-xs font-bold transition-colors cursor-pointer ${
                  vibOn ? 'bg-[#22C55E]/15 text-[#4ADE80]' : 'bg-white/[0.06] text-[#9398A6]'
                }`}
              >
                {vibOn ? t('common.on') : t('common.off')}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 py-2 border-b border-white/[0.06]">
              <div className="flex items-center gap-3 text-sm text-[#F5F2EB] min-w-0">
                <Sparkles className={`w-4 h-4 shrink-0 ${coachOn ? 'text-[#EAB308]' : 'text-[#6E7382]'}`} />
                <span className="truncate">{t('viral.coachVoiceLabel')}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => playCoachCue('victory', { force: true })}
                  className="px-2.5 py-1 rounded-md border border-[#EAB308]/40 bg-[#EAB308]/10 text-[#FDE047] font-mono text-[11px] font-bold cursor-pointer hover:bg-[#EAB308]/20 transition-colors"
                >
                  ▶
                </button>
                <button
                  type="button"
                  onClick={toggleCoach}
                  className={`px-3 py-1 rounded-md font-mono text-xs font-bold transition-colors cursor-pointer ${
                    coachOn ? 'bg-[#22C55E]/15 text-[#4ADE80]' : 'bg-white/[0.06] text-[#9398A6]'
                  }`}
                >
                  {coachOn ? t('common.on') : t('common.off')}
                </button>
              </div>
            </div>

            <div className="pt-1 space-y-2">
              <div className="text-xs font-mono text-[#9398A6]">{t('profile.language')}</div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'uz', label: 'O‘zbek' },
                  { id: 'ru', label: 'Русский' },
                  { id: 'en', label: 'English' }
                ] as { id: Lang; label: string }[]).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLang(l.id)}
                    className={`py-2.5 px-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      lang === l.id
                        ? 'bg-[#FF5C1A] border-[#FF5C1A] text-[#09090B]'
                        : 'bg-[#171A22] border-white/[0.08] text-[#C4C8D4]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Wallet Ledger */}
          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                {t('profile.ledgerTitle')}
              </h2>
              <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#EAB308] tabular-nums">
                <CurrencyIcon size={16} />
                {(wallet?.balance ?? 0).toLocaleString()}
              </span>
            </div>
            {wallet && (
              <div className="grid grid-cols-2 border-b border-white/[0.07] divide-x divide-y divide-white/[0.06] bg-[#0D0E12]/60">
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-[#6E7382]">{t('profile.bucketEarned')}</div>
                  <div className="font-mono text-sm font-bold text-[#4ADE80] tabular-nums mt-0.5">
                    {(wallet.earned_balance ?? wallet.balance ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-[#6E7382]">{t('profile.bucketBonus')}</div>
                  <div className="font-mono text-sm font-bold text-[#FDE047] tabular-nums mt-0.5">
                    {(wallet.bonus_balance ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-[#6E7382]">{t('profile.bucketPurchased')}</div>
                  <div className="font-mono text-sm font-bold text-[#60A5FA] tabular-nums mt-0.5">
                    {(wallet.purchased_balance ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-[#6E7382]">{t('profile.bucketLocked')}</div>
                  <div className="font-mono text-sm font-bold text-[#9398A6] tabular-nums mt-0.5">
                    {(wallet.locked_balance ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>
            )}
            {ledger.length === 0 ? (
              <div className="p-6 text-sm text-[#6E7382]">{t('profile.ledgerEmpty')}</div>
            ) : (
              <div className="divide-y divide-white/[0.05] max-h-[280px] overflow-y-auto">
                {ledger.map((row) => (
                  <div key={row.id} className="px-6 py-3 flex items-center justify-between gap-4 text-sm">
                    <div className="min-w-0">
                      <div className="text-[#F5F2EB] font-medium truncate">
                        {REASON_LABELS[row.reason] ?? row.reason}
                      </div>
                      <div className="font-mono text-[11px] text-[#6E7382]">
                        {new Date(row.created_at).toLocaleString()}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        row.delta >= 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'
                      }`}
                    >
                      {row.delta >= 0 ? `+${row.delta}` : row.delta}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Referral */}
          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-4 sm:p-6 space-y-3.5 sm:space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl sm:text-2xl font-bold uppercase text-[#F5F2EB] leading-none">
                {t('profile.inviteTitle')}
              </h2>
              <span className="font-mono text-xs text-[#9398A6] tabular-nums whitespace-nowrap shrink-0">
                {ref.count} {t('profile.friendsCount')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.08] font-mono text-sm sm:text-base font-bold tracking-widest text-[#F5F2EB] truncate">
                {ref.code ?? '—'}
              </div>
              <button
                type="button"
                onClick={copyReferral}
                className="p-2.5 rounded-lg border border-white/12 text-[#C4C8D4] hover:text-[#F5F2EB] hover:bg-white/[0.04] cursor-pointer"
                aria-label="Copy"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
            <a
              href={telegramShareUrl(shareUrl, 'Pushup Legends arenasida menga qo‘shil!')}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#7DD3FC] hover:bg-[#38BDF8]/15 text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <Share2 className="w-4 h-4" />
              {t('profile.shareTelegram')}
            </a>
          </div>

          {/* Danger Zone */}
          <div className="rounded-2xl bg-[#151011] border border-[#EF4444]/25 p-6 space-y-3">
            <h3 className="font-display text-xl font-bold uppercase text-[#FCA5A5]">
              {t('profile.deleteTitle')}
            </h3>
            <p className="text-xs text-[#9398A6]">{t('profile.deleteDesc')}</p>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#EF4444]/40 text-[#FCA5A5] hover:bg-[#EF4444]/10 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {t('profile.deleteTitle')}
            </button>
          </div>
        </div>
      </div>

      {/* Delete confirmation modal */}
      {deleteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setDeleteOpen(false)}
        >
          <div
            className="w-full max-w-sm max-h-[90dvh] overflow-y-auto bg-[#111318] border border-white/12 rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
              {t('common.confirm')}
            </h3>
            <p className="text-xs text-[#9398A6]">
              {t('profile.deletePrompt')} <b className="text-[#F5F2EB] font-mono">{profile.username}</b>
            </p>
            <input
              type="text"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder={profile.username}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.1] font-mono text-sm text-[#F5F2EB]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="flex-1 min-h-[44px] py-2.5 rounded-lg border border-white/12 text-xs font-semibold text-[#C4C8D4] cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="flex-1 min-h-[44px] py-2.5 rounded-lg bg-[#EF4444] text-white text-xs font-bold uppercase cursor-pointer"
              >
                {deleting ? '...' : t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      <AvatarPickerModal
        open={pickerOpen}
        currentAvatarId={profile.avatar_id}
        level={info.level}
        onClose={() => setPickerOpen(false)}
        onSelect={handleSelectAvatar}
      />
    </div>
  );
}
