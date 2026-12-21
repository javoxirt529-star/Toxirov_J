import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import { supabase } from '../lib/supabase';
import { getLevelInfo, getRank } from '../levels';
import { fetchUserAchievements } from '../lib/data';
import { ACHIEVEMENTS } from '../achievements';
import { useToast } from '../components/Toast';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { Privacy } from './Privacy';
import { Terms } from './Terms';
import { useT } from '../i18n';
import { LANGS } from '../i18n/translations';
import { getSoundEnabled, setSoundEnabled, getVibrationEnabled, setVibrationEnabled } from '../lib/settings';
import { playTick } from '../lib/sound';
import { fetchLedger, REASON_LABELS, type Wallet, type LedgerEntry } from '../lib/wallet';
import { deleteOwnAccount } from '../lib/account';
import { getReferralInfo, type ReferralInfo } from '../lib/referral';
import { telegramShareUrl } from '../lib/telegram';
import {
  ProfileIcon,
  TrophyIcon,
  WalletIcon,
  UsersIcon,
  ActivityIcon,
  SettingsIcon,
  LogoutIcon,
  AlertIcon,
  ShieldIcon,
  StarIcon,
  AwardIcon,
  PushupIcon,
  FlameIcon
} from '../components/Icons';

interface Props {
  profile: Profile;
  refresh: () => Promise<void>;
  onLogout: () => void;
  wallet: Wallet | null;
}


export function Profile({ profile, refresh, onLogout, wallet }: Props) {
  const toast = useToast();
  const { t, lang, setLang } = useT();
  const [sound, setSound] = useState(getSoundEnabled());
  const [vibration, setVibration] = useState(getVibrationEnabled());
  const info = getLevelInfo(profile.xp);
  const rank = getRank(info.level);
  const [fullName, setFullName] = useState(profile.full_name);
  const [username, setUsername] = useState(profile.username);
  const [saving, setSaving] = useState(false);
  const [achIds, setAchIds] = useState<string[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [deleteStep, setDeleteStep] = useState(1);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [refInfo, setRefInfo] = useState<ReferralInfo>({ code: null, count: 0, can_apply: false });
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);

  useEffect(() => {
    fetchUserAchievements().then(setAchIds);
    fetchLedger(profile.id, 15).then(setLedger);
    getReferralInfo().then(setRefInfo);
  }, [profile, wallet]);

  function copyRefLink() {
    if (!refInfo.code) return;
    const url = `${window.location.origin}/?ref=${refInfo.code}`;
    navigator.clipboard?.writeText(url).then(() => toast('Havola nusxalandi!', 'success')).catch(() => {});
  }

  function shareRef() {
    if (!refInfo.code) return;
    const url = `${window.location.origin}/?ref=${refInfo.code}`;
    const text = "PUSHUP LEGENDS ga qo'shil! O'zingni yeng. Afsonaga aylan.";
    if (navigator.share) {
      navigator.share({ title: 'PUSHUP LEGENDS', text, url }).catch(() => {});
    } else {
      copyRefLink();
    }
  }

  async function handleSave() {
    const fn = fullName.trim();
    const un = username.trim().toLowerCase();
    if (fn.length < 2 || fn.length > 60) { toast('Ism 2-60 ta belgi bo\'lishi kerak', 'error'); return; }
    if (!/^[a-z0-9_]{3,16}$/.test(un)) { toast('Username noto\'g\'ri formatda', 'error'); return; }
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ full_name: fn, username: un }).eq('id', profile.id);
    setSaving(false);
    if (error) {
      if (error.code === '23505') toast('Bu username band', 'error');
      else toast('Yangilash amalga oshmadi', 'error');
      return;
    }
    toast('Profil yangilandi!', 'success');
    await refresh();
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      await deleteOwnAccount(deleteConfirm);
      toast('Hisob o\'chirildi', 'success');
      onLogout();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="page grain">
      <div className="page-head mb-24">
        <div className="page-title">
          <ProfileIcon size={28} className="mr-2 text-orange" />
          {t('nav.profile')}
        </div>
      </div>

      <div className="section-panel mb-24 gold-panel">
        <div className="flex items-center gap-6" style={{ flexWrap: 'wrap' }}>
          <div className="avatar">{profile.full_name.charAt(0).toUpperCase()}</div>
          <div className="flex-1 min-w-0">
            <h2 className="name" style={{ fontSize: 24, fontWeight: 900 }}>{profile.full_name}</h2>
            <div className="handle text-orange font-bold">@{profile.username}</div>
            <div className="row wrap gap-2 mt-4">
              <span className="badge badge-orange"><ShieldIcon size={14} className="mr-1" /> {rank.title}</span>
              <span className="badge badge-muted"><StarIcon size={14} className="mr-1 text-yellow" /> {info.level}-daraja</span>
              {profile.is_admin && <span className="badge badge-green"><AwardIcon size={14} className="mr-1" /> Admin</span>}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-4 mb-24">
        <div className="stat-tile">
          <div className="st-icon"><ActivityIcon size={20} /></div>
          <span className="st-label">XP</span>
          <span className="st-value">{profile.xp.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <div className="st-icon"><PushupIcon size={20} /></div>
          <span className="st-label">Push-up</span>
          <span className="st-value">{profile.pushups.toLocaleString()}</span>
        </div>
        <div className="stat-tile">
          <div className="st-icon"><TrophyIcon size={20} /></div>
          <span className="st-label">G'alabalar</span>
          <span className="st-value">{profile.completed.length}</span>
        </div>
        <div className="stat-tile">
          <div className="st-icon"><FlameIcon size={20} /></div>
          <span className="st-label">Seriya</span>
          <span className="st-value">{profile.best_streak}</span>
        </div>
      </div>

      <div className="grid grid-2 mb-24">
        <div className="section-panel">
          <div className="card-title mb-6"><WalletIcon size={20} className="text-orange" /> YADRO hamyoni</div>
          <div className="flex items-center gap-4">
            <CurrencyIcon size={44} />
            <div>
              <div className="st-value" style={{ color: 'var(--orange-soft)', fontSize: 32 }}>{wallet?.balance ?? 0}</div>
              <div className="tiny text-dim font-bold uppercase letter-spacing-1">Jami topilgan: {wallet?.total_earned ?? 0}</div>
            </div>
          </div>
        </div>

        <div className="section-panel">
          <div className="card-title mb-6"><UsersIcon size={20} className="text-orange" /> Do'stni taklif qilish</div>
          {refInfo.code && (
            <div className="col gap-3">
              <div className="flex items-center gap-2">
                <input className="input flex-1" value={refInfo.code} readOnly style={{ fontWeight: 800, letterSpacing: 3, textAlign: 'center', fontSize: 18 }} />
               <button className="btn btn-ghost btn-sm px-4" onClick={copyRefLink} title="Nusxa">Nusxa</button>
              </div>
              <div className="flex gap-2">
                <button className="btn btn-ghost btn-sm flex-1" onClick={() => window.open(telegramShareUrl(`${window.location.origin}/?ref=${refInfo.code}`, "PUSHUP LEGENDS ga qo'shil!"), '_blank')}>
               Telegram
                </button>
                <button className="btn btn-primary btn-sm flex-1" onClick={shareRef}>
                  Ulashish
                </button>
              </div>
              <div className="tiny text-dim font-bold text-center">Taklif qilinganlar: {refInfo.count} · +20 YADRO bonus</div>
            </div>
          )}
        </div>
      </div>

      <div className="section-panel mb-24">
        <div className="card-title mb-6"><ActivityIcon size={20} className="text-orange" /> Oxirgi harakatlar</div>
        {ledger.length === 0 ? (
          <div className="text-dim text-center py-6">Hozircha harakatlar yo'q.</div>
        ) : (
          <div className="col gap-2">
            {ledger.map((l) => (
              <div key={l.id} className="ledger-row" style={{ background: 'rgba(255,255,255,0.02)' }}>
                <span className={`delta ${l.delta >= 0 ? 'pos' : 'neg'}`}>{l.delta >= 0 ? '+' : ''}{l.delta}</span>
                <span className="reason">{REASON_LABELS[l.reason] ?? l.reason}</span>
                <span className="time">{new Date(l.created_at).toLocaleDateString('uz')}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-2 mb-24">
        <div className="section-panel">
          <div className="card-title mb-6"><SettingsIcon size={20} className="text-orange" /> Profilni tahrirlash</div>
          <div className="field">
            <label>To'liq ism</label>
            <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={60} />
          </div>
          <div className="field">
            <label>Username</label>
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={16} />
            <div className="hint">3-16: kichik harf, raqam, _</div>
          </div>
          <button className="btn btn-primary btn-block rounded-full mt-2" disabled={saving} onClick={handleSave}>
            {saving ? 'Saqlanmoqda...' : "O'zgarishlarni saqlash"}
          </button>
        </div>

        <div className="section-panel">
          <div className="card-title mb-6"><SettingsIcon size={20} className="text-orange" /> {t('profile.settings')}</div>
          <div className="col gap-4">
            <div className="flex between center">
              <span className="font-bold">{t('profile.sound')}</span>
              <button
                className={`btn btn-sm px-6 rounded-full ${sound ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => {
                  const next = !sound;
                  setSound(next);
                  setSoundEnabled(next);
                  if (next) playTick();
                }}
              >
                {sound ? 'YONIQ' : 'OCHIQ'}
              </button>
            </div>
            <div className="flex between center">
              <span className="font-bold">{t('profile.vibration')}</span>
              <button
                className={`btn btn-sm px-6 rounded-full ${vibration ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => {
                  const next = !vibration;
                  setVibration(next);
                  setVibrationEnabled(next);
                  if (next) navigator.vibrate?.(60);
                }}
              >
                {vibration ? 'YONIQ' : 'OCHIQ'}
              </button>
            </div>
            <div className="field mb-0">
              <label>{t('profile.language')}</label>
              <div className="tabs-premium mt-2" style={{ width: '100%' }}>
                {LANGS.map((l) => (
                  <button
                    key={l.code}
                    className={`tab flex-1 ${lang === l.code ? 'active' : ''}`}
                    onClick={() => setLang(l.code)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="section-panel mb-24 gold-panel">
        <div className="card-title mb-6"><TrophyIcon size={20} className="text-gold" /> Yutuqlar ({achIds.length}/{ACHIEVEMENTS.length})</div>
        <div className="ach-grid">
          {ACHIEVEMENTS.map((a) => (
            <div key={a.id} className={`ach-tile ${achIds.includes(a.id) ? '' : 'locked'}`}>
              <div className="ach-emoji">{a.emoji}</div>
              <div className="ach-title">{a.title}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="col gap-4">
        <button className="btn btn-ghost btn-block rounded-full" onClick={onLogout}>
          <LogoutIcon size={18} className="mr-2" /> {t('profile.logout')}
        </button>

        <div className="section-panel" style={{ borderColor: 'rgba(239,68,68,0.2)' }}>
          <div className="card-title text-red"><AlertIcon size={20} className="mr-2" /> Hisobni o'chirish</div>
          <p className="text-dim small mb-4">Bu amal qaytarib bo'lmaydi. Barcha ma'lumotingiz o'chiriladi.</p>

          {deleteStep === 1 ? (
            <button className="btn btn-danger btn-block btn-sm rounded-full" onClick={() => setDeleteStep(2)}>
              O'CHIRISHNI BOSHLASH
            </button>
          ) : (
            <div className="col gap-4">
              <div className="field mb-0">
                <label>Tasdiqlash uchun username: <b className="text-orange">@{profile.username}</b></label>
                <input
                  className="input"
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value.toLowerCase())}
                  placeholder={profile.username}
                  maxLength={16}
                />
              </div>
              <div className="row gap-2">
                <button className="btn btn-ghost flex-1 rounded-full" disabled={deleting} onClick={() => { setDeleteStep(1); setDeleteConfirm(''); }}>
                  Bekor qilish
                </button>
                <button
                  className="btn btn-danger flex-1 rounded-full"
                  disabled={deleting || deleteConfirm !== profile.username}
                  onClick={handleDeleteAccount}
                >
                  {deleting ? "O'chirilmoqda..." : "HISOBNI O'CHIRISH"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="text-center mt-24 pb-12 small flex center justify-center gap-4">
        <button onClick={() => setLegal('privacy')} className="text-dim hover:text-orange transition font-bold uppercase letter-spacing-1">Maxfiylik</button>
        <span className="text-faint">|</span>
        <button onClick={() => setLegal('terms')} className="text-dim hover:text-orange transition font-bold uppercase letter-spacing-1">Shartlar</button>
      </div>

      {legal === 'privacy' && <Privacy onClose={() => setLegal(null)} />}
      {legal === 'terms' && <Terms onClose={() => setLegal(null)} />}
    </div>
  );
}
