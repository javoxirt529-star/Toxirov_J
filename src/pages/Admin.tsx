import { useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Camera,
  CheckCircle2,
  Coins,
  CreditCard,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import {
  adminAdjustCurrency,
  adminBan,
  adminDashboard,
  adminDeleteUser,
  adminFetchSkins,
  adminGrantItem,
  adminListUsers,
  adminResetProgress,
  adminUpdateUser,
  adminUpsertItem,
  fetchAdminLog,
  fetchPaymentsSummary,
  fetchTreasurySummary,
  takeTreasurySnapshot,
  toggleYadroPackage,
  type AdminLogEntry,
  type AdminSkinItem,
  type AdminUser,
  type DashboardStats,
  type PaymentsSummary,
  type TreasurySummary
} from '../lib/admin';
import {
  PAYMENT_PROVIDER_LABELS,
  PAYMENT_STATUS_LABELS,
  formatMinorMoney,
  totalPackageYadro
} from '../lib/payments';
import { SkeletonPreview } from '../components/SkeletonPreview';
import { RARITIES, RARITY_COLORS, type SkinConfig } from '../lib/shop';
import { useToast } from '../components/Toast';
import { AdminDropsPanel } from '../components/AdminDropsPanel';
import { AdminSalePanel } from '../components/AdminSalePanel';
import { GAME_CONFIG } from '../lib/gameConfig';
import { auditUnearnedAchievements } from '../achievements';
import { loadDemoState, isOwnerEmail } from '../lib/demoStore';
import { supabase, configured } from '../lib/supabase';
import { getLevelInfo } from '../levels';
import { useT } from '../i18n';

function createBlankSkin(): AdminSkinItem {
  return {
    id: 0,
    name: 'YANGI OLOV SKIN',
    description: 'Admin tomonidan yaratilgan maxsus skelet skini.',
    rarity: 'Epik',
    price: 250,
    active: true,
    available_until: null,
    config: {
      stroke: '#FF5C1A',
      strokeWidth: 5,
      glow: 14,
      glowColor: 'rgba(255,92,26,0.75)',
      jointColor: '#FDE047',
      jointRadius: 6,
      jointShape: 'diamond',
      animation: 'pulse',
      particles: { type: 'fire', count: 12, color: '#FBBF24' },
      repBurst: { color: '#FF5C1A', count: 16 }
    }
  };
}

function hexToRgba(hex: string, alpha = 0.72): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,92,26,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function Admin() {
  const toast = useToast();
  const { t } = useT();
  const [tab, setTab] = useState<'overview' | 'sale' | 'treasury' | 'payments' | 'drops' | 'users' | 'skins' | 'log'>('overview');
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [treasury, setTreasury] = useState<TreasurySummary | null>(null);
  const [treasuryError, setTreasuryError] = useState<string | null>(null);
  const [payments, setPayments] = useState<PaymentsSummary | null>(null);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);
  const [takingSnapshot, setTakingSnapshot] = useState(false);
  const [auditBusy, setAuditBusy] = useState(false);
  const [auditRows, setAuditRows] = useState<Array<{ username: string; level: number; overAwardedXp: number; ids: string[] }> | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [skins, setSkins] = useState<AdminSkinItem[]>([]);
  const [logs, setLogs] = useState<AdminLogEntry[]>([]);
  const [query, setQuery] = useState('');
  const [skinQuery, setSkinQuery] = useState('');
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [editXp, setEditXp] = useState(0);
  const [editPush, setEditPush] = useState(0);
  const [yadroDelta, setYadroDelta] = useState(100);
  const [grantSkinId, setGrantSkinId] = useState<number>(22);

  // Live Skin Creator / Editor State
  const [editorSkin, setEditorSkin] = useState<AdminSkinItem | null>(null);
  const [editorCfg, setEditorCfg] = useState<SkinConfig | null>(null);
  const [jsonMode, setJsonMode] = useState(false);
  const [rawJson, setRawJson] = useState('');
  const [savingSkin, setSavingSkin] = useState(false);

  async function handleRunXpAudit() {
    setAuditBusy(true);
    try {
      if (!configured) {
        const s = loadDemoState();
        const res = auditUnearnedAchievements(
          {
            xp: s.profile.xp,
            pushups: s.profile.pushups,
            completed: s.profile.completed,
            streak: s.profile.streak,
            best_streak: s.profile.best_streak
          },
          s.achievements
        );
        if (res.unearned.length > 0) {
          setAuditRows([
            {
              username: s.profile.username,
              level: getLevelInfo(s.profile.xp).level,
              overAwardedXp: res.totalOverAwardedXp,
              ids: res.unearned.map((a) => a.id)
            }
          ]);
        } else {
          setAuditRows([]);
        }
        return;
      }

      const { data, error } = await supabase.rpc('admin_audit_unearned_achievements');
      if (error) throw new Error(error.message);
      const list = ((data as Array<{ username: string; player_level: number; over_awarded_xp: number; unearned_ids: string[] }>) ?? []).map(
        (r) => ({
          username: r.username,
          level: r.player_level,
          overAwardedXp: r.over_awarded_xp,
          ids: r.unearned_ids ?? []
        })
      );
      setAuditRows(list);
    } catch (e) {
      toast((e as Error).message || 'Audit ishga tushmadi', 'error');
    } finally {
      setAuditBusy(false);
    }
  }

  async function refreshAll() {
    try {
      const [st, ul, sk, lg] = await Promise.all([
        adminDashboard(),
        adminListUsers(query, 0),
        adminFetchSkins(),
        fetchAdminLog()
      ]);
      setStats(st);
      setUsers(ul.users);
      setSkins(sk);
      setLogs(lg);
      try {
        const tr = await fetchTreasurySummary();
        setTreasury(tr);
        setTreasuryError(null);
      } catch (te) {
        setTreasuryError((te as Error).message || 'G‘azna jadvali hali Supabase’da yoqilmagan');
      }
      try {
        const pm = await fetchPaymentsSummary();
        setPayments(pm);
        setPaymentsError(null);
      } catch (pe) {
        setPaymentsError((pe as Error).message || 'To‘lov jadvali hali Supabase’da yoqilmagan');
      }
    } catch (e) {
      toast((e as Error).message || 'Admin ma’lumotlari yuklanmadi', 'error');
    }
  }

  async function handleTogglePackage(id: string, nextActive: boolean) {
    try {
      await toggleYadroPackage(id, nextActive);
      setPayments((prev) =>
        prev
          ? {
              ...prev,
              packages: prev.packages.map((p) => (p.id === id ? { ...p, active: nextActive } : p))
            }
          : prev
      );
      toast(nextActive ? 'Paket yoqildi' : 'Paket yashirildi', 'success');
    } catch (e) {
      toast((e as Error).message || 'Paket holati o‘zgarmadi', 'error');
    }
  }

  async function handleTakeSnapshot() {
    setTakingSnapshot(true);
    try {
      const snap = await takeTreasurySnapshot();
      setTreasury((prev) =>
        prev
          ? { ...prev, snapshots: [snap, ...prev.snapshots].slice(0, 10) }
          : prev
      );
      toast('G‘azna tekshiruv snapshot saqlandi', 'success');
    } catch (e) {
      toast((e as Error).message || 'Snapshot olib bo‘lmadi', 'error');
    } finally {
      setTakingSnapshot(false);
    }
  }

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tab !== 'users') return;
    adminListUsers(query, 0)
      .then((res) => setUsers(res.users))
      .catch(() => {});
  }, [query, tab]);

  function openSkinEditor(sk: AdminSkinItem) {
    setEditorSkin({ ...sk });
    setEditorCfg(JSON.parse(JSON.stringify(sk.config)) as SkinConfig);
    setRawJson(JSON.stringify(sk.config, null, 2));
    setJsonMode(false);
  }

  function updateCfg(patch: Partial<SkinConfig>) {
    setEditorCfg((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      setRawJson(JSON.stringify(next, null, 2));
      return next;
    });
  }

  async function handleSaveSkin() {
    if (!editorSkin || !editorCfg) return;
    if (!editorSkin.name.trim()) {
      toast('Skin nomini kiriting', 'error');
      return;
    }
    setSavingSkin(true);
    try {
      const finalCfg = jsonMode ? JSON.parse(rawJson) : editorCfg;
      const savedId = await adminUpsertItem({
        id: editorSkin.id,
        name: editorSkin.name,
        rarity: editorSkin.rarity,
        price: editorSkin.price,
        active: editorSkin.active,
        description: editorSkin.description,
        config: finalCfg
      });
      toast(
        editorSkin.id === 0
          ? `Yangi skin qo‘shildi: ${editorSkin.name} (#${savedId})`
          : `${editorSkin.name} yangilandi`,
        'success'
      );
      setEditorSkin(null);
      setEditorCfg(null);
      await refreshAll();
    } catch (e) {
      toast((e as Error).message || 'JSON yoki sozlamalar noto‘g‘ri', 'error');
    } finally {
      setSavingSkin(false);
    }
  }

  function openEdit(u: AdminUser) {
    setEditing(u);
    setEditXp(u.xp);
    setEditPush(u.pushups);
  }

  async function saveEdit() {
    if (!editing) return;
    try {
      await adminUpdateUser({
        id: editing.id,
        xp: editXp,
        pushups: editPush,
        full_name: editing.full_name,
        username: editing.username
      });
      toast('Foydalanuvchi yangilandi', 'success');
      setEditing(null);
      await refreshAll();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  async function handleAdjustCurrency(mode: 'add' | 'subtract') {
    if (!editing) return;
    try {
      const next = await adminAdjustCurrency(editing.id, mode, Math.abs(yadroDelta), 'admin_panel');
      toast(`Yangi balans: ${next} YADRO`, 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  async function handleGrantSkin() {
    if (!editing) return;
    try {
      await adminGrantItem(editing.id, grantSkinId);
      toast('Skin berildi', 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  const filteredSkins = skins.filter(
    (s) =>
      !skinQuery.trim() ||
      s.name.toLowerCase().includes(skinQuery.toLowerCase()) ||
      s.rarity.toLowerCase().includes(skinQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            Admin Panel
          </h1>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5 sm:mt-2">
            Faqat egasi uchun: foydalanuvchilar, YADRO, skin yaratish va jurnal.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-[#111318] border border-white/[0.08] w-fit max-w-full overflow-x-auto no-scrollbar">
          {([
            { id: 'overview', label: 'Umumiy' },
            { id: 'sale', label: 'Chegirma %' },
            { id: 'treasury', label: 'G‘azna' },
            { id: 'payments', label: 'To‘lovlar' },
            { id: 'drops', label: 'Droplar' },
            { id: 'users', label: 'Foydalanuvchilar' },
            { id: 'skins', label: `Skinlar (${skins.length})` },
            { id: 'log', label: 'Jurnal' }
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
              <div className="flex items-center gap-2 text-xs font-mono text-[#9398A6] uppercase">
                <Users className="w-4 h-4 text-[#FF5C1A]" /> Jami foydalanuvchi
              </div>
              <div className="font-display text-5xl font-extrabold text-[#F5F2EB] tabular-nums mt-2">
                {(stats?.total_users ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
              <div className="flex items-center gap-2 text-xs font-mono text-[#9398A6] uppercase">
                <Activity className="w-4 h-4 text-[#22C55E]" /> Bugun faol
              </div>
              <div className="font-display text-5xl font-extrabold text-[#F5F2EB] tabular-nums mt-2">
                {(stats?.active_today ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
              <div className="flex items-center gap-2 text-xs font-mono text-[#9398A6] uppercase">
                <Shield className="w-4 h-4 text-[#EAB308]" /> Jami skinlar
              </div>
              <div className="font-display text-5xl font-extrabold text-[#F5F2EB] tabular-nums mt-2">
                {skins.length}
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-5 space-y-3">
              <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                Yarador Boss balans parametrlari
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
                <div className="p-3 rounded-lg bg-[#0D0E12] border border-white/[0.06]">
                  <div className="text-[#6E7382]">Yarador oyna</div>
                  <div className="text-[#F5F2EB] font-bold mt-0.5">{Math.round(GAME_CONFIG.woundedBossWindowMs / 60000)} daqiqa</div>
                </div>
                <div className="p-3 rounded-lg bg-[#0D0E12] border border-white/[0.06]">
                  <div className="text-[#6E7382]">Yutqazish XP limiti</div>
                  <div className="text-[#FF8047] font-bold mt-0.5">{GAME_CONFIG.defeatXpDailyCap} XP/kun</div>
                </div>
                <div className="p-3 rounded-lg bg-[#0D0E12] border border-white/[0.06]">
                  <div className="text-[#6E7382]">Toza texnika kriti</div>
                  <div className="text-[#4ADE80] font-bold mt-0.5">
                    ≤{GAME_CONFIG.perfectElbowDownMaxDeg}° / ≥{GAME_CONFIG.perfectElbowUpMinDeg}° (×{GAME_CONFIG.perfectRepDamage})
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#0D0E12] border border-white/[0.06]">
                  <div className="text-[#6E7382]">Raid kunlik limit</div>
                  <div className="text-[#38BDF8] font-bold mt-0.5">{GAME_CONFIG.raidDailyContributionCap} / kun</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-5 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                  {t('admin.auditBtn')}
                </div>
                <p className="text-xs text-[#9398A6]">
                  Hech qanday foydalanuvchi ma’lumoti o‘chirilmaydi — faqat tekshiruv hisoboti ko‘rsatiladi.
                </p>
              </div>
              <button
                type="button"
                disabled={auditBusy}
                onClick={handleRunXpAudit}
                className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
              >
                {auditBusy ? '...' : t('admin.auditBtn')}
              </button>
              {auditRows !== null && (
                <div className="rounded-xl bg-[#0D0E12] border border-white/[0.07] p-3 text-xs font-mono space-y-1.5">
                  {auditRows.length === 0 ? (
                    <div className="text-[#4ADE80]">{t('admin.auditClean')}</div>
                  ) : (
                    auditRows.map((row) => (
                      <div key={row.username} className="flex items-center justify-between gap-2 text-[#FDE047]">
                        <span className="truncate">
                          @{row.username} (LVL {row.level}) · {row.ids.join(', ')}
                        </span>
                        <span className="shrink-0 font-bold">
                          {t('admin.auditFound')}: {row.overAwardedXp} XP
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'treasury' && (
        <div className="space-y-6">
          {treasuryError && (
            <div className="rounded-xl bg-[#EAB308]/10 border border-[#EAB308]/35 px-4 py-3 text-sm text-[#FDE047]">
              Supabase bazangizda <code className="font-mono">phase24_core_economy_treasury.sql</code> ishga tushirilgandan keyin jonli G‘azna ko‘rsatkichlari ko‘rinadi. ({treasuryError})
            </div>
          )}

          {treasury && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
                  <div className="flex items-center gap-2 text-xs font-mono text-[#9398A6] uppercase">
                    <Coins className="w-4 h-4 text-[#EAB308]" /> Muomaladagi YADRO
                  </div>
                  <div className="font-display text-4xl font-extrabold text-[#F5F2EB] tabular-nums mt-2">
                    {treasury.live.total_spendable.toLocaleString()}
                  </div>
                  <div className="text-[11px] font-mono text-[#6E7382] mt-1">
                    {treasury.live.wallet_count} ta hamyon · {treasury.live.total_locked.toLocaleString()} muzlatilgan
                  </div>
                </div>

                <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
                  <div className="text-xs font-mono text-[#9398A6] uppercase">Bugun chiqarildi</div>
                  <div className="font-display text-4xl font-extrabold text-[#4ADE80] tabular-nums mt-2">
                    +{treasury.live.minted_today.toLocaleString()}
                  </div>
                  <div className="text-[11px] font-mono text-[#6E7382] mt-1">
                    Bugun sarflandi: -{treasury.live.spent_today.toLocaleString()}
                  </div>
                </div>

                <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
                  <div className="text-xs font-mono text-[#9398A6] uppercase">Taqsimot (4 cho‘ntak)</div>
                  <div className="font-mono text-xs text-[#C4C8D4] space-y-1 mt-2 tabular-nums">
                    <div className="flex justify-between"><span>Ishlab topilgan:</span><b className="text-[#4ADE80]">{treasury.live.earned_balance.toLocaleString()}</b></div>
                    <div className="flex justify-between"><span>Bonus:</span><b className="text-[#FDE047]">{treasury.live.bonus_balance.toLocaleString()}</b></div>
                    <div className="flex justify-between"><span>Xarid qilingan:</span><b className="text-[#60A5FA]">{treasury.live.purchased_balance.toLocaleString()}</b></div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-[#9398A6] uppercase">Balans nazorati</div>
                    <div className="flex items-center gap-2 mt-2 font-mono text-sm font-bold">
                      <CheckCircle2 className={`w-4 h-4 ${treasury.live.bucket_sum_mismatch === 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`} />
                      <span className={treasury.live.bucket_sum_mismatch === 0 ? 'text-[#4ADE80]' : 'text-[#FCA5A5]'}>
                        Farq: {treasury.live.bucket_sum_mismatch}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={takingSnapshot}
                    onClick={handleTakeSnapshot}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {takingSnapshot ? 'Saqlanmoqda...' : 'Tekshiruv snapshot olish'}
                  </button>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-white/[0.07] font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                    G‘azna fondlari
                  </div>
                  <div className="divide-y divide-white/[0.05]">
                    {treasury.pools.map((p) => (
                      <div key={p.code} className="px-5 py-3 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-sm font-semibold text-[#F5F2EB]">{p.label}</div>
                          <div className="font-mono text-[11px] text-[#6E7382]">{p.code}</div>
                        </div>
                        <div className={`font-mono text-sm font-bold tabular-nums ${p.balance >= 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'}`}>
                          {p.balance >= 0 ? `+${p.balance.toLocaleString()}` : p.balance.toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-white/[0.07] font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                    So‘nggi tekshiruvlar
                  </div>
                  {treasury.snapshots.length === 0 ? (
                    <div className="p-5 text-sm text-[#6E7382]">Hozircha snapshot olinmagan.</div>
                  ) : (
                    <div className="divide-y divide-white/[0.05]">
                      {treasury.snapshots.map((sn) => (
                        <div key={sn.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs font-mono">
                          <div>
                            <div className="text-[#F5F2EB] font-semibold">
                              {sn.total_user_spendable.toLocaleString()} YADRO ({sn.wallet_count} hamyon)
                            </div>
                            <div className="text-[#6E7382]">{new Date(sn.created_at).toLocaleString()}</div>
                          </div>
                          <span className={sn.bucket_sum_mismatch === 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'}>
                            Farq: {sn.bucket_sum_mismatch}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-[#111318] border border-white/[0.08] px-4 py-3 flex items-center gap-3 text-sm text-[#C4C8D4]">
            <CreditCard className="w-4 h-4 text-[#EAB308] shrink-0" />
            <span>
              Haqiqiy to‘lov tizimlari (Payme, Click, Uzum Pay, Stripe) hali ulanmagan — barcha tushumlar faqat server orqali tasdiqlangan buyurtmalardan hisoblanadi.
            </span>
          </div>

          {paymentsError && (
            <div className="rounded-xl bg-[#EAB308]/10 border border-[#EAB308]/35 px-4 py-3 text-sm text-[#FDE047]">
              Supabase bazangizda <code className="font-mono">phase25_payment_ledger.sql</code> ishga tushirilgandan keyin jonli to‘lovlar jadvali ishlaydi. ({paymentsError})
            </div>
          )}

          {payments && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
                  <div className="text-xs font-mono text-[#9398A6] uppercase">Tasdiqlangan tushum (UZS)</div>
                  <div className="font-display text-4xl font-extrabold text-[#4ADE80] tabular-nums mt-2">
                    {formatMinorMoney(payments.revenue.uzs_minor, 'UZS')}
                  </div>
                </div>
                <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
                  <div className="text-xs font-mono text-[#9398A6] uppercase">Tasdiqlangan tushum (USD)</div>
                  <div className="font-display text-4xl font-extrabold text-[#60A5FA] tabular-nums mt-2">
                    {formatMinorMoney(payments.revenue.usd_minor, 'USD')}
                  </div>
                </div>
                <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
                  <div className="text-xs font-mono text-[#9398A6] uppercase">Tasdiqlangan tushum (EUR)</div>
                  <div className="font-display text-4xl font-extrabold text-[#F5F2EB] tabular-nums mt-2">
                    {formatMinorMoney(payments.revenue.eur_minor, 'EUR')}
                  </div>
                </div>
                <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5">
                  <div className="text-xs font-mono text-[#9398A6] uppercase">Buyurtmalar</div>
                  <div className="font-display text-4xl font-extrabold text-[#EAB308] tabular-nums mt-2">
                    {payments.counts.paid} <span className="text-xl text-[#6E7382]">/ {payments.counts.total}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#6E7382] mt-1">
                    Kutilmoqda: {payments.counts.pending} · Qaytarilgan: {payments.counts.refunded}
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-white/[0.07] font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                    YADRO paketlari ({payments.packages.length})
                  </div>
                  <div className="divide-y divide-white/[0.05]">
                    {payments.packages.map((pkg) => (
                      <div key={pkg.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#F5F2EB]">
                            {pkg.title}{' '}
                            <span className="font-mono text-xs text-[#EAB308]">
                              ({totalPackageYadro(pkg).toLocaleString()} YADRO)
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-[#9398A6] mt-0.5 tabular-nums">
                            {formatMinorMoney(pkg.price_uzs_tiyin, 'UZS')} · {formatMinorMoney(pkg.price_usd_cents, 'USD')} · {formatMinorMoney(pkg.price_eur_cents, 'EUR')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleTogglePackage(pkg.id, !pkg.active)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold transition-colors shrink-0 ${
                            pkg.active
                              ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#4ADE80]'
                              : 'border-white/12 text-[#9398A6]'
                          }`}
                        >
                          {pkg.active ? 'FAOL' : 'YASHIRIN'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-white/[0.07] font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                    So‘nggi buyurtmalar
                  </div>
                  {payments.orders.length === 0 ? (
                    <div className="p-5 text-sm text-[#6E7382]">
                      Hozircha tasdiqlangan to‘lov buyurtmalari yo‘q.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.05]">
                      {payments.orders.map((ord) => (
                        <div key={ord.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs font-mono">
                          <div>
                            <div className="text-[#F5F2EB] font-semibold">
                              {PAYMENT_PROVIDER_LABELS[ord.provider] ?? ord.provider} · {ord.product_id ?? ord.package_id ?? 'Buyurtma'}
                            </div>
                            <div className="text-[#6E7382]">
                              {PAYMENT_STATUS_LABELS[ord.status] ?? ord.status} · {new Date(ord.created_at).toLocaleString()}
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="text-[#4ADE80] font-bold">
                              {formatMinorMoney(ord.amount_minor, ord.currency)}
                            </div>
                            <div className="text-[#9398A6]">
                              +{ord.yadro_amount + ord.bonus_yadro} YADRO
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'sale' && <AdminSalePanel />}

      {tab === 'drops' && <AdminDropsPanel />}

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-[#6E7382] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Username yoki ism bo‘yicha qidirish..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#111318] border border-white/[0.08] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB]"
            />
          </div>

          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] font-mono uppercase text-[#6E7382]">
                  <th className="py-3 px-5">Foydalanuvchi</th>
                  <th className="py-3 px-4 text-right">XP</th>
                  <th className="py-3 px-4 text-right">Push-up</th>
                  <th className="py-3 px-5 text-right">Amal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-5">
                      <div className="text-sm font-semibold text-[#F5F2EB] flex items-center gap-2">
                        {u.full_name}
                        {u.banned && <span className="text-[10px] font-mono text-[#F87171]">BAN</span>}
                      </div>
                      <div className="font-mono text-xs text-[#6E7382]">@{u.username}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-sm text-[#FF8047] text-right tabular-nums">{u.xp}</td>
                    <td className="py-3 px-4 font-mono text-sm text-[#F5F2EB] text-right tabular-nums">{u.pushups}</td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="min-h-[34px] px-3 py-1.5 rounded-lg border border-white/12 text-xs font-semibold text-[#F5F2EB] hover:bg-white/[0.05] cursor-pointer"
                        >
                          Tahrirlash
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          aria-label={t('admin.deleteUser')}
                          title={t('admin.deleteUser')}
                          className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-[#EF4444]/35 text-[#FCA5A5] hover:bg-[#EF4444]/15 inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'skins' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-[#6E7382] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={skinQuery}
                onChange={(e) => setSkinQuery(e.target.value)}
                placeholder="Skin nomi yoki nodirligi..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#111318] border border-white/[0.08] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB]"
              />
            </div>

            <button
              type="button"
              data-testid="add-skin-btn"
              onClick={() => openSkinEditor(createBlankSkin())}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Yangi skin qo‘shish
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredSkins.slice(0, 48).map((sk) => (
              <button
                key={sk.id}
                type="button"
                onClick={() => openSkinEditor(sk)}
                className="rounded-xl bg-[#111318] border border-white/[0.08] hover:border-[#FF5C1A]/50 p-4 text-left transition-colors"
              >
                <div className="bg-[#09090B] rounded-lg flex items-center justify-center py-2 mb-3">
                  <SkeletonPreview config={sk.config} size={106} />
                </div>
                <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                  <span style={{ color: RARITY_COLORS[sk.rarity] ?? '#9CA3AF' }}>
                    {sk.rarity} · #{sk.id}
                  </span>
                  {!sk.active && <span className="text-[#F87171]">Yashirin</span>}
                </div>
                <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB] leading-tight mt-0.5 truncate">
                  {sk.name}
                </div>
                <div className="font-mono text-xs text-[#9398A6] mt-1">{sk.price} YADRO</div>
              </button>
            ))}
          </div>
          {filteredSkins.length > 48 && (
            <p className="text-xs font-mono text-[#6E7382] text-center">
              Yana {filteredSkins.length - 48} ta skin mavjud — qidiruv orqali tez topishingiz mumkin.
            </p>
          )}
        </div>
      )}

      {tab === 'log' && (
        <div className="rounded-2xl bg-[#111318] border border-white/[0.08] divide-y divide-white/[0.05]">
          {logs.map((l) => (
            <div key={l.id} className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
              <div>
                <div className="font-mono text-xs text-[#FF8047] font-semibold">{l.action}</div>
                <div className="text-xs text-[#C4C8D4] mt-0.5">{l.details ?? '—'}</div>
              </div>
              <div className="font-mono text-[11px] text-[#6E7382]">
                {new Date(l.created_at).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* User Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setEditing(null)}>
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#111318] border border-white/12 rounded-2xl p-5 sm:p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                @{editing.username}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#9398A6] hover:text-[#F5F2EB]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">XP</span>
                <input
                  type="number"
                  value={editXp}
                  onChange={(e) => setEditXp(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] font-mono text-sm text-[#F5F2EB]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-mono text-[#9398A6]">Push-up</span>
                <input
                  type="number"
                  value={editPush}
                  onChange={(e) => setEditPush(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] font-mono text-sm text-[#F5F2EB]"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={saveEdit}
                className="flex-1 min-w-[100px] min-h-[42px] py-2.5 rounded-lg bg-[#FF5C1A] text-[#09090B] text-xs font-bold uppercase cursor-pointer"
              >
                Saqlash
              </button>
              <button
                type="button"
                onClick={async () => {
                  await adminBan(editing.id, !editing.banned);
                  setEditing(null);
                  await refreshAll();
                }}
                className="min-h-[42px] px-3.5 py-2.5 rounded-lg border border-[#EF4444]/40 text-[#FCA5A5] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" /> {editing.banned ? 'Unban' : 'Ban'}
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(editing)}
                className="min-h-[42px] px-3.5 py-2.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/50 text-[#FCA5A5] hover:bg-[#EF4444]/25 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> {t('admin.deleteUser')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await adminResetProgress(editing.id);
                  setEditing(null);
                  await refreshAll();
                }}
                className="min-h-[42px] px-3.5 py-2.5 rounded-lg border border-white/12 text-[#C4C8D4] text-xs font-semibold cursor-pointer"
              >
                Reset
              </button>
            </div>

            <div className="pt-3 border-t border-white/[0.07] space-y-2">
              <div className="text-[11px] font-mono text-[#9398A6]">YADRO boshqaruvi</div>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={yadroDelta}
                  onChange={(e) => setYadroDelta(Number(e.target.value))}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] font-mono text-sm text-[#F5F2EB]"
                />
                <button
                  type="button"
                  onClick={() => handleAdjustCurrency('add')}
                  className="px-3.5 rounded-lg bg-[#22C55E]/20 text-[#4ADE80] text-xs font-bold"
                >
                  + Qo‘shish
                </button>
                <button
                  type="button"
                  onClick={() => handleAdjustCurrency('subtract')}
                  className="px-3.5 rounded-lg bg-[#EF4444]/20 text-[#F87171] text-xs font-bold"
                >
                  - Ayirish
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.07] flex gap-2">
              <select
                value={grantSkinId}
                onChange={(e) => setGrantSkinId(Number(e.target.value))}
                className="flex-1 px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] text-xs text-[#F5F2EB]"
              >
                {skins.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleGrantSkin}
                className="px-3.5 rounded-lg border border-[#EAB308]/40 text-[#FDE047] text-xs font-semibold inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" /> Berish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => !deletingUser && setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#111318] border border-[#EF4444]/45 p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5 text-[#F87171]">
              <Trash2 className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-2xl font-extrabold uppercase text-[#F5F2EB]">
                {t('admin.deleteTitle')}
              </h3>
            </div>
            <div className="rounded-xl bg-[#0D0E12] border border-white/[0.08] px-3.5 py-2.5">
              <div className="text-sm font-bold text-[#F5F2EB]">{deleteTarget.full_name}</div>
              <div className="font-mono text-xs text-[#9398A6]">@{deleteTarget.username}</div>
            </div>
            <p className="text-xs sm:text-sm text-[#9398A6] leading-relaxed">
              {deleteTarget.is_admin || isOwnerEmail(loadDemoState().profile.email) && deleteTarget.id === loadDemoState().profile.id
                ? t('admin.deleteSelfBlocked')
                : t('admin.deleteWarn')}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-white/[0.12] text-xs font-semibold text-[#C4C8D4] cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={deletingUser || deleteTarget.is_admin}
                onClick={async () => {
                  setDeletingUser(true);
                  try {
                    await adminDeleteUser(deleteTarget.id);
                    toast(t('admin.deletedToast'), 'success');
                    if (editing?.id === deleteTarget.id) setEditing(null);
                    setDeleteTarget(null);
                    await refreshAll();
                  } catch (err) {
                    toast((err as Error).message || t('common.error'), 'error');
                  } finally {
                    setDeletingUser(false);
                  }
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#EF4444] hover:bg-[#DC2626] disabled:opacity-45 text-white text-xs font-extrabold uppercase cursor-pointer"
              >
                {deletingUser ? '...' : t('admin.deleteConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Skin Creator / Editor Modal */}
      {editorSkin && editorCfg && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => { setEditorSkin(null); setEditorCfg(null); }}
        >
          <div
            className="w-full max-w-3xl max-h-[90dvh] overflow-y-auto bg-[#111318] border border-white/12 rounded-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/[0.07]">
              <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F5F2EB]">
                {editorSkin.id === 0 ? 'Yangi skin yaratish' : `Skin tahrirlash #${editorSkin.id}`}
              </h3>
              <button
                type="button"
                onClick={() => { setEditorSkin(null); setEditorCfg(null); }}
                className="p-1.5 rounded-lg text-[#9398A6] hover:text-[#F5F2EB]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid md:grid-cols-12">
              {/* Live Animated Pedestal */}
              <div className="md:col-span-5 bg-[#09090B] surface-grid flex flex-col items-center justify-center p-6 border-b md:border-b-0 md:border-r border-white/[0.07]">
                <SkeletonPreview config={editorCfg} large />
                <div className="mt-3 text-center">
                  <div
                    className="font-mono text-[11px] uppercase font-bold"
                    style={{ color: RARITY_COLORS[editorSkin.rarity] ?? '#9CA3AF' }}
                  >
                    {editorSkin.rarity}
                  </div>
                  <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
                    {editorSkin.name || 'SKIN NOMI'}
                  </div>
                  <div className="font-mono text-xs text-[#EAB308]">{editorSkin.price} YADRO</div>
                </div>
              </div>

              {/* Builder Controls */}
              <div className="md:col-span-7 p-4 sm:p-6 space-y-4 max-h-[75dvh] overflow-y-auto">
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] font-mono text-[#9398A6]">Skin nomi</span>
                    <input
                      type="text"
                      value={editorSkin.name}
                      onChange={(e) => setEditorSkin({ ...editorSkin, name: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] text-sm font-semibold text-[#F5F2EB]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-mono text-[#9398A6]">Nodirlik</span>
                    <select
                      value={editorSkin.rarity}
                      onChange={(e) => setEditorSkin({ ...editorSkin, rarity: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] text-sm text-[#F5F2EB]"
                    >
                      {RARITIES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-mono text-[#9398A6]">Tavsif</span>
                  <input
                    type="text"
                    value={editorSkin.description}
                    onChange={(e) => setEditorSkin({ ...editorSkin, description: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] text-sm text-[#F5F2EB]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3 items-end">
                  <label className="space-y-1">
                    <span className="text-[11px] font-mono text-[#9398A6]">Narx (YADRO)</span>
                    <input
                      type="number"
                      min={0}
                      value={editorSkin.price}
                      onChange={(e) => setEditorSkin({ ...editorSkin, price: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] font-mono text-sm text-[#F5F2EB]"
                    />
                  </label>
                  <label className="flex items-center gap-2 py-2.5 px-3 rounded-lg bg-[#0D0E12] border border-white/[0.1] text-xs text-[#F5F2EB] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editorSkin.active}
                      onChange={(e) => setEditorSkin({ ...editorSkin, active: e.target.checked })}
                      className="accent-[#FF5C1A]"
                    />
                    Do‘konda ko‘rinsin
                  </label>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                  <span className="text-xs font-mono text-[#9398A6] uppercase">Vizual effektlar</span>
                  <button
                    type="button"
                    onClick={() => setJsonMode((v) => !v)}
                    className="text-xs font-mono text-[#FF8047] hover:underline"
                  >
                    {jsonMode ? 'Oddiy konstruktor' : 'JSON tahrirlash'}
                  </button>
                </div>

                {jsonMode ? (
                  <textarea
                    value={rawJson}
                    onChange={(e) => setRawJson(e.target.value)}
                    rows={8}
                    className="w-full p-3 rounded-lg bg-[#0D0E12] border border-white/[0.1] font-mono text-xs text-[#F5F2EB]"
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-[#9398A6]">Skelet rangi</span>
                        <input
                          type="color"
                          value={editorCfg.stroke.startsWith('#') ? editorCfg.stroke : '#FF5C1A'}
                          onChange={(e) =>
                            updateCfg({ stroke: e.target.value, glowColor: hexToRgba(e.target.value, 0.72) })
                          }
                          className="w-full h-9 rounded bg-[#0D0E12] border border-white/[0.1] cursor-pointer"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-[#9398A6]">Bo‘g‘im rangi</span>
                        <input
                          type="color"
                          value={editorCfg.jointColor.startsWith('#') ? editorCfg.jointColor : '#FDE047'}
                          onChange={(e) => updateCfg({ jointColor: e.target.value })}
                          className="w-full h-9 rounded bg-[#0D0E12] border border-white/[0.1] cursor-pointer"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-[#9398A6]">Animatsiya</span>
                        <select
                          value={editorCfg.animation ?? 'none'}
                          onChange={(e) => updateCfg({ animation: e.target.value as SkinConfig['animation'] })}
                          className="w-full px-2 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] text-xs text-[#F5F2EB]"
                        >
                          <option value="none">Oddiy</option>
                          <option value="pulse">Pulse</option>
                          <option value="wave">Wave</option>
                          <option value="rainbow">Rainbow</option>
                          <option value="glitch">Glitch</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-[#9398A6]">Bo‘g‘im shakli</span>
                        <select
                          value={editorCfg.jointShape ?? 'circle'}
                          onChange={(e) => updateCfg({ jointShape: e.target.value as SkinConfig['jointShape'] })}
                          className="w-full px-2 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] text-xs text-[#F5F2EB]"
                        >
                          <option value="circle">Doira</option>
                          <option value="diamond">Olmos</option>
                          <option value="star">Yulduz</option>
                          <option value="ring">Halqa</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-[#9398A6]">Zarrachalar</span>
                        <select
                          value={editorCfg.particles?.type ?? 'none'}
                          onChange={(e) => {
                            const v = e.target.value;
                            updateCfg({
                              particles:
                                v === 'none'
                                  ? undefined
                                  : { type: v as 'fire' | 'snow' | 'star' | 'spark', count: 12, color: editorCfg.jointColor }
                            });
                          }}
                          className="w-full px-2 py-2 rounded-lg bg-[#0D0E12] border border-white/[0.1] text-xs text-[#F5F2EB]"
                        >
                          <option value="none">Yo‘q</option>
                          <option value="fire">Olov</option>
                          <option value="snow">Muz</option>
                          <option value="star">Yulduz</option>
                          <option value="spark">Uchqun</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-[#9398A6]">Chiziq qalinligi: {editorCfg.strokeWidth}</span>
                        <input
                          type="range"
                          min={2}
                          max={8}
                          value={editorCfg.strokeWidth}
                          onChange={(e) => updateCfg({ strokeWidth: Number(e.target.value) })}
                          className="w-full accent-[#FF5C1A]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-[#9398A6]">Nur (Glow): {editorCfg.glow}</span>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          value={editorCfg.glow}
                          onChange={(e) => updateCfg({ glow: Number(e.target.value) })}
                          className="w-full accent-[#FF5C1A]"
                        />
                      </label>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={savingSkin}
                  onClick={handleSaveSkin}
                  className="w-full py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors"
                >
                  {savingSkin ? 'Saqlanmoqda...' : editorSkin.id === 0 ? 'Skinni do‘konga qo‘shish' : 'O‘zgarishlarni saqlash'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
