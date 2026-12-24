import { useEffect, useState, type FormEvent } from 'react';
import {
  Copy,
  LogOut,
  Save,
  Share2,
  Shield,
  Trash2,
  Volume2,
  VolumeX,
  Vibrate
} from 'lucide-react';
import type { Profile } from '../App';
import { getLevelInfo, getRank } from '../levels';
import { fetchLedger, REASON_LABELS, type LedgerEntry, type Wallet } from '../lib/wallet';
import { getReferralInfo, type ReferralInfo } from '../lib/referral';
import { deleteOwnAccount } from '../lib/account';
import {
  getSoundEnabled,
  getVibrationEnabled,
  setSoundEnabled,
  setVibrationEnabled
} from '../lib/settings';
import { telegramShareUrl } from '../lib/telegram';
import { supabase, configured } from '../lib/supabase';
import { mutateDemo } from '../lib/demoStore';
import { AchievementCard } from '../components/AchievementCard';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { useToast } from '../components/Toast';
import { useT } from '../i18n';
import type { Lang } from '../i18n/translations';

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
  const { lang, setLang } = useT();
  const toast = useToast();
  const info = getLevelInfo(profile.xp);
  const rank = getRank(info.level);

  const [fullName, setFullName] = useState(profile.full_name);
  const [username, setUsername] = useState(profile.username);
  const [saving, setSaving] = useState(false);
  const [soundOn, setSoundOn] = useState(getSoundEnabled());
  const [vibOn, setVibOn] = useState(getVibrationEnabled());
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [ref, setRef] = useState<ReferralInfo>({ code: null, count: 0, can_apply: false });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setFullName(profile.full_name);
    setUsername(profile.username);
  }, [profile.full_name, profile.username]);

  useEffect(() => {
    fetchLedger(profile.id, 15).then(setLedger).catch(() => {});
    getReferralInfo().then(setRef).catch(() => {});
  }, [profile.id, wallet?.balance]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanUser = username.trim().toLowerCase();
    if (!cleanName || !/^[a-z0-9_]{3,16}$/.test(cleanUser)) {
      toast('Ism yoki username noto‘g‘ri', 'error');
      return;
    }
    setSaving(true);
    try {
      if (!configured) {
        mutateDemo((s) => {
          s.profile.full_name = cleanName;
          s.profile.username = cleanUser;
        });
      } else {
        const { error } = await supabase
          .from('profiles')
          .update({ full_name: cleanName, username: cleanUser })
          .eq('id', profile.id);
        if (error) throw new Error(error.message);
      }
      await refresh();
      toast('Profil saqlandi', 'success');
    } catch (err) {
      toast((err as Error).message || 'Saqlashda xatolik', 'error');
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

  function copyReferral() {
    if (!ref.code) return;
    navigator.clipboard?.writeText(ref.code).then(
      () => toast('Referal kodi nusxalandi', 'success'),
      () => toast(ref.code ?? '', 'success')
    );
  }

  async function handleDelete() {
    if (deleteConfirm.trim().toLowerCase() !== profile.username.toLowerCase()) {
      toast('Username mos kelmadi', 'error');
      return;
    }
    setDeleting(true);
    try {
      await deleteOwnAccount(deleteConfirm.trim());
      toast('Hisob tiklandi / o‘chirildi', 'success');
      setDeleteOpen(false);
      onSignOut();
    } catch (err) {
      toast((err as Error).message || 'Xatolik', 'error');
    } finally {
      setDeleting(false);
    }
  }

  const shareUrl = `https://pushup-legends-javox.netlify.app/?ref=${ref.code ?? ''}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            Profil
          </h1>
          <p className="text-sm text-[#9398A6] mt-2 font-mono">
            {rank.tier} · {rank.title} · {info.level}-daraja
            {userEmail ? ` · ${userEmail}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <Shield className="w-4 h-4" />
              Admin
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/12 text-xs font-semibold text-[#C4C8D4] hover:text-[#F5F2EB] hover:bg-white/[0.04] transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Chiqish
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Edit Form */}
          <form
            onSubmit={handleSave}
            className="rounded-2xl bg-[#111318] border border-white/[0.08] p-6 space-y-4"
          >
            <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
              Shaxsiy ma’lumotlar
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-mono text-[#9398A6]">To‘liq ism</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB]"
                />
              </label>
              <label className="space-y-1.5 block">
                <span className="text-xs font-mono text-[#9398A6]">Username</span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none text-sm font-mono text-[#F5F2EB]"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saqlanmoqda...' : 'Saqlash'}
            </button>
          </form>

          {/* Achievement Share Card */}
          <AchievementCard profile={profile} wallet={wallet} />

          {/* Wallet Ledger */}
          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                YADRO tarixi
              </h2>
              <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#EAB308] tabular-nums">
                <CurrencyIcon size={16} />
                {(wallet?.balance ?? 0).toLocaleString()}
              </span>
            </div>
            {wallet && (
              <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-white/[0.07] divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06] bg-[#0D0E12]/60">
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-[#6E7382]">Ishlab topilgan</div>
                  <div className="font-mono text-sm font-bold text-[#4ADE80] tabular-nums mt-0.5">
                    {(wallet.earned_balance ?? wallet.balance ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-[#6E7382]">Bonus</div>
                  <div className="font-mono text-sm font-bold text-[#FDE047] tabular-nums mt-0.5">
                    {(wallet.bonus_balance ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-[#6E7382]">Xarid qilingan</div>
                  <div className="font-mono text-sm font-bold text-[#60A5FA] tabular-nums mt-0.5">
                    {(wallet.purchased_balance ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-[10px] font-mono uppercase text-[#6E7382]">Muzlatilgan</div>
                  <div className="font-mono text-sm font-bold text-[#9398A6] tabular-nums mt-0.5">
                    {(wallet.locked_balance ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>
            )}
            {ledger.length === 0 ? (
              <div className="p-6 text-sm text-[#6E7382]">Hozircha tranzaksiyalar yo‘q.</div>
            ) : (
              <div className="divide-y divide-white/[0.05]">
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
        </div>

        {/* Right column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Preferences */}
          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">Sozlamalar</h2>

            <div className="flex items-center justify-between py-2 border-b border-white/[0.06]">
              <div className="flex items-center gap-3 text-sm text-[#F5F2EB]">
                {soundOn ? <Volume2 className="w-4 h-4 text-[#FF5C1A]" /> : <VolumeX className="w-4 h-4 text-[#6E7382]" />}
                Ovoz effektlari
              </div>
              <button
                type="button"
                onClick={toggleSound}
                className={`px-3 py-1 rounded-md font-mono text-xs font-bold transition-colors ${
                  soundOn ? 'bg-[#22C55E]/15 text-[#4ADE80]' : 'bg-white/[0.06] text-[#9398A6]'
                }`}
              >
                {soundOn ? 'YONIQ' : 'O‘CHIQ'}
              </button>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-white/[0.06]">
              <div className="flex items-center gap-3 text-sm text-[#F5F2EB]">
                <Vibrate className={`w-4 h-4 ${vibOn ? 'text-[#FF5C1A]' : 'text-[#6E7382]'}`} />
                Vibratsiya
              </div>
              <button
                type="button"
                onClick={toggleVib}
                className={`px-3 py-1 rounded-md font-mono text-xs font-bold transition-colors ${
                  vibOn ? 'bg-[#22C55E]/15 text-[#4ADE80]' : 'bg-white/[0.06] text-[#9398A6]'
                }`}
              >
                {vibOn ? 'YONIQ' : 'O‘CHIQ'}
              </button>
            </div>

            <div className="pt-1 space-y-2">
              <div className="text-xs font-mono text-[#9398A6]">Til</div>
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
                    className={`py-2 rounded-lg border text-xs font-semibold transition-colors ${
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

          {/* Referral */}
          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">Do‘stlarni taklif qilish</h2>
              <span className="font-mono text-xs text-[#9398A6] tabular-nums">{ref.count} ta do‘st</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.08] font-mono text-base font-bold tracking-widest text-[#F5F2EB]">
                {ref.code ?? '—'}
              </div>
              <button
                type="button"
                onClick={copyReferral}
                className="p-2.5 rounded-lg border border-white/12 text-[#C4C8D4] hover:text-[#F5F2EB] hover:bg-white/[0.04]"
                aria-label="Nusxa olish"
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
              Telegram orqali ulashish
            </a>
          </div>

          {/* Danger Zone */}
          <div className="rounded-2xl bg-[#151011] border border-[#EF4444]/25 p-6 space-y-3">
            <h3 className="font-display text-xl font-bold uppercase text-[#FCA5A5]">Hisobni o‘chirish</h3>
            <p className="text-xs text-[#9398A6]">
              Barcha natijalar, XP va skinlar qaytarib bo‘lmas tarzda o‘chiriladi.
            </p>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#EF4444]/40 text-[#FCA5A5] hover:bg-[#EF4444]/10 text-xs font-semibold transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Hisobni o‘chirish
            </button>
          </div>
        </div>
      </div>

      {/* Delete confirmation modal */}
      {deleteOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setDeleteOpen(false)}>
          <div
            className="w-full max-w-sm bg-[#111318] border border-white/12 rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">Tasdiqlash</h3>
            <p className="text-xs text-[#9398A6]">
              Davom etish uchun username’ingizni kiriting: <b className="text-[#F5F2EB] font-mono">{profile.username}</b>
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
                className="flex-1 py-2.5 rounded-lg border border-white/12 text-xs font-semibold text-[#C4C8D4]"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="flex-1 py-2.5 rounded-lg bg-[#EF4444] text-white text-xs font-bold uppercase"
              >
                {deleting ? '...' : 'O‘chirish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
