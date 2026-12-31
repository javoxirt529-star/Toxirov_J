import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Check,
  Copy,
  Crown,
  Edit3,
  Flag,
  LogOut,
  Plus,
  Search,
  Trash2,
  UserMinus,
  Users,
  X
} from 'lucide-react';
import type { Profile } from '../App';
import { getLevelInfo } from '../levels';
import { formatPlayerLocation } from '../lib/centralAsia';
import {
  CLANS_CHANGED_EVENT,
  MAX_CLAN_MEMBERS,
  MIN_CLAN_MEMBERS,
  createClan,
  findUserClan,
  getClanTotals,
  isClanActive,
  isClanFull,
  joinClan,
  joinClanByCode,
  kickClanMember,
  leaveClan,
  listClans,
  processClanAvatarFile,
  sortClansByStrength,
  updateClan,
  type Clan
} from '../lib/clans';
import { AvatarCircle } from '../components/AvatarCircle';
import { useToast } from '../components/Toast';
import { useT } from '../i18n';

interface Props {
  profile: Profile;
}

function ClanAvatar({
  src,
  name,
  size = 'md'
}: {
  src: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims = size === 'lg' ? 'w-20 h-20 rounded-2xl text-2xl' : size === 'sm' ? 'w-11 h-11 rounded-xl text-sm' : 'w-14 h-14 rounded-xl text-lg';
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`${dims} object-cover border border-white/[0.14] bg-[#09090B] shrink-0`}
      />
    );
  }
  const initial = name.trim().slice(0, 2).toUpperCase() || 'CL';
  return (
    <div
      className={`${dims} bg-gradient-to-br from-[#FF5C1A]/25 via-[#191410] to-[#EAB308]/20 border border-[#FF5C1A]/35 flex items-center justify-center font-display font-extrabold text-[#FDE047] shrink-0`}
    >
      {initial}
    </div>
  );
}

export function Clans({ profile }: Props) {
  const { t, lang } = useT();
  const toast = useToast();
  const [clans, setClans] = useState<Clan[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'mine' | 'browse'>('mine');
  const [search, setSearch] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);

  // Create / Edit modal state
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formAvatar, setFormAvatar] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Leave confirm modal
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listClans();
      setClans(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener(CLANS_CHANGED_EVENT, handler);
    return () => window.removeEventListener(CLANS_CHANGED_EVENT, handler);
  }, [load]);

  const myClan = useMemo(() => findUserClan(clans, profile.id), [clans, profile.id]);
  const isLeader = myClan?.leaderId === profile.id;

  // Default to browse tab if user has no clan yet on initial load
  useEffect(() => {
    if (!loading && !myClan && tab === 'mine' && clans.length > 0) {
      // keep user choice friendly without fighting clicks
    }
  }, [loading, myClan, tab, clans.length]);

  const sortedClans = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = !q
      ? clans
      : clans.filter(
          (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
        );
    return sortClansByStrength(filtered);
  }, [clans, search]);

  const meMemberPayload = useMemo(
    () => ({
      userId: profile.id,
      fullName: profile.full_name,
      username: profile.username,
      avatarId: profile.avatar_id ?? 'cinder',
      xp: profile.xp,
      totalPushups: profile.pushups,
      level: getLevelInfo(profile.xp).level,
      city: profile.city ?? null,
      country: profile.country ?? null
    }),
    [profile]
  );

  function openCreateModal() {
    setFormName('');
    setFormDesc('');
    setFormAvatar(null);
    setModalMode('create');
  }

  function openEditModal() {
    if (!myClan) return;
    setFormName(myClan.name);
    setFormDesc(myClan.description);
    setFormAvatar(myClan.avatarDataUrl);
    setModalMode('edit');
  }

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarBusy(true);
    try {
      const dataUrl = await processClanAvatarFile(file);
      setFormAvatar(dataUrl);
    } catch (err) {
      toast((err as Error).message || t('common.error'), 'error');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleSubmitModal(e: FormEvent) {
    e.preventDefault();
    if (!modalMode) return;
    setBusy(true);
    try {
      if (modalMode === 'create') {
        await createClan({
          name: formName,
          description: formDesc,
          avatarDataUrl: formAvatar,
          creator: meMemberPayload
        });
        toast(t('clans.created'), 'success');
        setTab('mine');
      } else if (myClan) {
        await updateClan(myClan.id, profile.id, {
          name: formName,
          description: formDesc,
          avatarDataUrl: formAvatar
        });
        toast(t('clans.updated'), 'success');
      }
      setModalMode(null);
      await load();
    } catch (err) {
      toast((err as Error).message || t('common.error'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin(clanId: string) {
    setBusy(true);
    try {
      await joinClan(clanId, meMemberPayload);
      toast(t('clans.joined'), 'success');
      setTab('mine');
      await load();
    } catch (err) {
      toast((err as Error).message || t('common.error'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinByCode(e: FormEvent) {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setBusy(true);
    try {
      await joinClanByCode(joinCode, meMemberPayload);
      setJoinCode('');
      toast(t('clans.joined'), 'success');
      setTab('mine');
      await load();
    } catch (err) {
      toast((err as Error).message || t('common.error'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveConfirm() {
    if (!myClan) return;
    setBusy(true);
    try {
      await leaveClan(myClan.id, profile.id);
      setLeaveConfirmOpen(false);
      toast(t('clans.left'), 'success');
      setTab('browse');
      await load();
    } catch (err) {
      toast((err as Error).message || t('common.error'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleKick(targetUserId: string) {
    if (!myClan) return;
    setBusy(true);
    try {
      await kickClanMember(myClan.id, profile.id, targetUserId);
      toast(t('clans.kicked'), 'success');
      await load();
    } catch (err) {
      toast((err as Error).message || t('common.error'), 'error');
    } finally {
      setBusy(false);
    }
  }

  function copyCode(code: string) {
    navigator.clipboard?.writeText(code).then(
      () => toast(t('clans.codeCopied'), 'success'),
      () => toast(code, 'success')
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#FF8047]">
            <Flag className="w-3.5 h-3.5" />
            <span>{t('clans.ruleHint')}</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none mt-1">
            {t('clans.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5">{t('clans.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-[#111318] border border-white/[0.08]">
            {([
              { id: 'mine', label: t('clans.tabMine') },
              { id: 'browse', label: t('clans.tabBrowse') }
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tab === item.id ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {!myClan && (
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EAB308] hover:bg-[#FACC15] text-[#09090B] text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {t('clans.createBtn')}
            </button>
          )}
        </div>
      </div>

      {/* Tab: My Clan */}
      {tab === 'mine' && (
        loading ? (
          <div className="h-44 rounded-2xl bg-[#111318] border border-white/[0.08] animate-pulse" />
        ) : !myClan ? (
          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-6 sm:p-10 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FF5C1A]/15 border border-[#FF5C1A]/35 flex items-center justify-center">
              <Users className="w-8 h-8 text-[#FF8047]" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#F5F2EB]">
                {t('clans.emptyMine')}
              </h2>
              <p className="text-xs sm:text-sm text-[#9398A6]">{t('clans.emptyMineHint')}</p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[48px] px-6 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-sm font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t('clans.createBtn')}
              </button>
              <button
                type="button"
                onClick={() => setTab('browse')}
                className="min-h-[48px] px-6 rounded-xl border border-white/[0.14] text-[#F5F2EB] text-sm font-semibold hover:bg-white/[0.05] cursor-pointer"
              >
                {t('clans.tabBrowse')}
              </button>
            </div>

            <form onSubmit={handleJoinByCode} className="pt-4 border-t border-white/[0.07] max-w-sm mx-auto flex gap-2">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={t('clans.codePlaceholder')}
                maxLength={10}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none font-mono text-sm text-[#F5F2EB] uppercase"
              />
              <button
                type="submit"
                disabled={busy || !joinCode.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-[#EAB308] text-[#09090B] text-xs font-extrabold uppercase disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {t('clans.joinBtn')}
              </button>
            </form>
          </div>
        ) : (() => {
          const totals = getClanTotals(myClan);
          const active = isClanActive(myClan);
          const full = isClanFull(myClan);
          return (
            <div className="space-y-4">
              {/* Clan Hero Card */}
              <div className="rounded-2xl bg-[#111318] border border-white/[0.09] p-4 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <ClanAvatar src={myClan.avatarDataUrl} name={myClan.name} size="lg" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-mono text-[11px] font-bold uppercase ${
                            active ? 'text-[#4ADE80]' : 'text-[#FDE047]'
                          }`}
                        >
                          {active ? t('clans.statusActive') : t('clans.statusWaiting')}
                        </span>
                        <span className="font-mono text-[11px] text-[#9398A6] tabular-nums">
                          {myClan.members.length}/{MAX_CLAN_MEMBERS}
                          {full ? ` · ${t('clans.statusFull')}` : ''}
                        </span>
                      </div>
                      <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none truncate">
                        {myClan.name}
                      </h2>
                      {myClan.description && (
                        <p className="text-xs sm:text-sm text-[#9398A6] leading-snug">{myClan.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyCode(myClan.code)}
                      className="min-h-[42px] px-3.5 rounded-xl bg-[#0D0E12] border border-white/[0.12] font-mono text-xs font-bold text-[#FDE047] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {myClan.code}
                    </button>
                    {isLeader && (
                      <button
                        type="button"
                        onClick={openEditModal}
                        className="min-h-[42px] px-3.5 rounded-xl border border-[#FF5C1A]/45 text-[#FF8047] hover:bg-[#FF5C1A]/10 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {t('clans.editBtn')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLeaveConfirmOpen(true)}
                      className="min-h-[42px] px-3.5 rounded-xl border border-[#EF4444]/40 text-[#FCA5A5] hover:bg-[#EF4444]/10 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      {myClan.members.length === 1 ? t('clans.disband') : t('clans.leave')}
                    </button>
                  </div>
                </div>

                {/* Stats Row */}
                <div className="grid grid-cols-3 gap-2.5 sm:gap-4 pt-4 border-t border-white/[0.07]">
                  <div className="rounded-xl bg-[#0D0E12] border border-white/[0.06] p-3">
                    <div className="text-[10px] sm:text-[11px] font-mono text-[#9398A6] truncate">{t('clans.membersTitle')}</div>
                    <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#F5F2EB] tabular-nums leading-tight">
                      {myClan.members.length}/{MAX_CLAN_MEMBERS}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0D0E12] border border-white/[0.06] p-3">
                    <div className="text-[10px] sm:text-[11px] font-mono text-[#9398A6] truncate">{t('clans.totalXp')}</div>
                    <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#FF8047] tabular-nums leading-tight">
                      {totals.totalXp.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0D0E12] border border-white/[0.06] p-3">
                    <div className="text-[10px] sm:text-[11px] font-mono text-[#9398A6] truncate">{t('clans.totalPushups')}</div>
                    <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#FDE047] tabular-nums leading-tight">
                      {totals.totalPushups.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Member Roster */}
              <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
                  <h3 className="font-display text-xl sm:text-2xl font-bold uppercase text-[#F5F2EB]">
                    {t('clans.membersTitle')} ({myClan.members.length}/{MAX_CLAN_MEMBERS})
                  </h3>
                  <span className="font-mono text-[11px] text-[#9398A6]">
                    MIN {MIN_CLAN_MEMBERS} · MAX {MAX_CLAN_MEMBERS}
                  </span>
                </div>
                <div className="divide-y divide-white/[0.05]">
                  {myClan.members.map((m) => {
                    const loc = formatPlayerLocation(m.country, m.city, lang);
                    const isMe = m.userId === profile.id;
                    return (
                      <div key={m.userId} className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-3 ${isMe ? 'bg-[#FF5C1A]/8' : ''}`}>
                        <div className="flex items-center gap-3 min-w-0">
                          <AvatarCircle avatarId={m.avatarId || 'cinder'} size="sm" selected={isMe} className="shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#F5F2EB] truncate">
                              {m.role === 'leader' && <Crown className="w-3.5 h-3.5 text-[#FDE047] shrink-0" />}
                              <span className="truncate">{m.fullName}</span>
                              {isMe && <span className="font-mono text-[10px] text-[#FF8047]">({t('common.you')})</span>}
                            </div>
                            <div className="font-mono text-[11px] text-[#9398A6] truncate">
                              @{m.username} · LVL {m.level}
                              {loc ? ` · ${loc}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right font-mono tabular-nums">
                            <div className="text-xs sm:text-sm font-bold text-[#FF8047]">{m.xp.toLocaleString()} XP</div>
                            <div className="text-[10px] sm:text-[11px] text-[#9398A6]">{m.totalPushups.toLocaleString()} rep</div>
                          </div>
                          {isLeader && !isMe && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleKick(m.userId)}
                              aria-label={t('clans.kick')}
                              title={t('clans.kick')}
                              className="w-9 h-9 rounded-lg border border-[#EF4444]/35 text-[#FCA5A5] hover:bg-[#EF4444]/15 flex items-center justify-center cursor-pointer"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()
      )}

      {/* Tab: Browse & Clan Leaderboard */}
      {tab === 'browse' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6E7382] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('clans.searchPlaceholder')}
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#111318] border border-white/[0.08] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB]"
              />
            </div>

            {!myClan && (
              <form onSubmit={handleJoinByCode} className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder={t('clans.codePlaceholder')}
                  maxLength={10}
                  className="w-40 sm:w-44 min-h-[44px] px-3 rounded-xl bg-[#111318] border border-white/[0.08] focus:border-[#FF5C1A] outline-none font-mono text-xs text-[#F5F2EB] uppercase"
                />
                <button
                  type="submit"
                  disabled={busy || !joinCode.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#EAB308] text-[#09090B] text-xs font-extrabold uppercase disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {t('clans.joinBtn')}
                </button>
              </form>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {sortedClans.map((clan, idx) => {
              const totals = getClanTotals(clan);
              const active = isClanActive(clan);
              const full = isClanFull(clan);
              const joined = clan.members.some((m) => m.userId === profile.id);
              return (
                <div
                  key={clan.id}
                  className={`rounded-2xl bg-[#111318] border p-4 flex flex-col justify-between gap-4 ${
                    joined ? 'border-[#FF5C1A]/50' : 'border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <ClanAvatar src={clan.avatarDataUrl} name={clan.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] sm:text-[11px]">
                        <span className="text-[#FDE047] font-bold">#{idx + 1}</span>
                        <span className={active ? 'text-[#4ADE80]' : 'text-[#FBBF24]'}>
                          {active ? t('clans.statusActive') : t('clans.statusWaiting')}
                        </span>
                        <span className="text-[#6E7382]">{clan.code}</span>
                      </div>
                      <h3 className="font-display text-2xl font-extrabold uppercase text-[#F5F2EB] leading-tight truncate mt-0.5">
                        {clan.name}
                      </h3>
                      {clan.description && (
                        <p className="text-xs text-[#9398A6] line-clamp-2 mt-1">{clan.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
                      <span className="text-[#F5F2EB] font-bold">
                        {clan.members.length}/{MAX_CLAN_MEMBERS}
                      </span>
                      <span className="text-[#FF8047] font-bold">{totals.totalXp.toLocaleString()} XP</span>
                      <span className="text-[#9398A6] hidden sm:inline">{totals.totalPushups.toLocaleString()} rep</span>
                    </div>

                    {joined ? (
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#4ADE80]">
                        <Check className="w-3.5 h-3.5" />
                        {t('clans.tabMine')}
                      </span>
                    ) : full ? (
                      <span className="font-mono text-xs font-bold text-[#9398A6]">{t('clans.statusFull')}</span>
                    ) : !myClan ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleJoin(clan.id)}
                        className="min-h-[38px] px-4 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-extrabold uppercase cursor-pointer"
                      >
                        {t('clans.joinBtn')}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create / Edit Clan Modal with Gallery Avatar Upload */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setModalMode(null)}
        >
          <form
            onSubmit={handleSubmitModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#111318] border border-white/[0.12] p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#F5F2EB]">
                {modalMode === 'create' ? t('clans.createBtn') : t('clans.editBtn')}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="w-9 h-9 rounded-lg border border-white/[0.1] flex items-center justify-center text-[#9398A6] hover:text-[#F5F2EB] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Avatar Picker from Gallery */}
            <div className="space-y-2">
              <span className="text-xs font-mono text-[#9398A6]">{t('clans.avatarLabel')}</span>
              <div className="flex items-center gap-4">
                <ClanAvatar src={formAvatar} name={formName || 'CL'} size="lg" />
                <div className="space-y-2 min-w-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={avatarBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#FF5C1A]/15 border border-[#FF5C1A]/45 text-[#FF8047] hover:bg-[#FF5C1A]/25 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {avatarBusy ? t('common.loading') : t('clans.avatarPick')}
                    </button>
                    {formAvatar && (
                      <button
                        type="button"
                        onClick={() => setFormAvatar(null)}
                        className="min-h-[40px] px-3 rounded-xl border border-white/[0.12] text-[#C4C8D4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t('clans.avatarRemove')}
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#6E7382] leading-snug">{t('clans.avatarHint')}</p>
                </div>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-mono text-[#9398A6]">{t('clans.nameLabel')}</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder={t('clans.namePlaceholder')}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0D0E12] border border-white/[0.12] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-mono text-[#9398A6]">{t('clans.descLabel')}</span>
              <textarea
                rows={2}
                maxLength={140}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder={t('clans.descPlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0D0E12] border border-white/[0.12] focus:border-[#FF5C1A] outline-none text-sm text-[#F5F2EB] resize-none"
              />
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="flex-1 min-h-[46px] rounded-xl border border-white/[0.12] text-sm font-semibold text-[#C4C8D4] cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={busy || avatarBusy || formName.trim().length < 3}
                className="flex-1 min-h-[46px] rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-50 text-[#09090B] text-sm font-extrabold uppercase cursor-pointer"
              >
                {busy ? t('common.saving') : modalMode === 'create' ? t('clans.createBtn') : t('common.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Leave / Disband Confirmation Modal */}
      {leaveConfirmOpen && myClan && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLeaveConfirmOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#111318] border border-[#EF4444]/40 p-6 space-y-4"
          >
            <h3 className="font-display text-2xl font-extrabold uppercase text-[#F5F2EB]">
              {myClan.members.length === 1 ? t('clans.disband') : t('clans.leave')}
            </h3>
            <p className="text-sm text-[#9398A6] leading-relaxed">{t('clans.leaveWarn')}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-white/[0.12] text-sm font-semibold text-[#C4C8D4] cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleLeaveConfirm}
                className="flex-1 min-h-[44px] rounded-xl bg-[#EF4444] text-white text-sm font-bold cursor-pointer"
              >
                {myClan.members.length === 1 ? t('clans.disband') : t('clans.leave')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
