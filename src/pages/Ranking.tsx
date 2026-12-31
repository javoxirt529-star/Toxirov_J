import { useEffect, useState } from 'react';
import { Crown, Flame, Globe2, Shield, Trophy, Users } from 'lucide-react';
import type { Profile } from '../App';
import { supabase, configured } from '../lib/supabase';
import { getLevelInfo, getRank } from '../levels';
import { AvatarCircle } from '../components/AvatarCircle';
import { formatPlayerLocation } from '../lib/centralAsia';
import { fetchClanWars, fetchRegionWars, type ClanWarRow, type RegionWarRow } from '../lib/regionAndClanWars';
import { useT } from '../i18n';

interface Row {
  user_id: string;
  username: string;
  full_name: string;
  xp: number;
  pushups: number;
  completed_count?: number;
  avatar_id?: string | null;
  country?: string | null;
  city?: string | null;
  is_test?: boolean;
}

function maskEmailLike(value: string | null | undefined, userId: string, fallbackPrefix: string): string {
  const clean = (value ?? '').trim();
  if (!clean || clean.includes('@')) {
    const suffix = userId.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase() || '000000';
    return `${fallbackPrefix}_${suffix}`;
  }
  return clean;
}

type Period = 'all' | 'month' | 'week' | 'day';
type BoardTab = 'players' | 'clans' | 'cities' | 'countries';

interface Props {
  profile: Profile;
}

const FALLBACK_AVATARS = ['phoenix', 'kitsune', 'spark', 'zephyr', 'toxin', 'cinder'];

function demoRows(profile: Profile, period: Period): Row[] {
  const mult = period === 'day' ? 0.08 : period === 'week' ? 0.32 : period === 'month' ? 0.65 : 1;
  const base: Row[] = [
    { user_id: 'r1', username: 'temur_apex', full_name: 'Temur Qodirov', xp: 14800, pushups: 2420, completed_count: 19, avatar_id: 'phoenix', country: 'UZ', city: 'Toshkent' },
    { user_id: 'r2', username: 'bekzod_iron', full_name: 'Bekzod Alimov', xp: 11250, pushups: 1840, completed_count: 15, avatar_id: 'kitsune', country: 'KZ', city: 'Almati' },
    { user_id: 'r3', username: 'sardor_fit', full_name: 'Sardor Karimov', xp: 8960, pushups: 1410, completed_count: 12, avatar_id: 'spark', country: 'UZ', city: 'Samarqand' },
    { user_id: 'r4', username: 'dilshod_pro', full_name: 'Dilshod Ergashev', xp: 6420, pushups: 980, completed_count: 9, avatar_id: 'zephyr', country: 'KG', city: 'Bishkek' },
    { user_id: 'r5', username: 'aziz_titan', full_name: 'Azizbek Normurodov', xp: 4100, pushups: 620, completed_count: 7, avatar_id: 'sol', country: 'TJ', city: 'Dushanbe' },
    {
      user_id: profile.id,
      username: profile.username,
      full_name: profile.full_name,
      xp: profile.xp,
      pushups: profile.pushups,
      completed_count: profile.completed.length,
      avatar_id: profile.avatar_id || 'cinder',
      country: profile.country ?? null,
      city: profile.city ?? null
    }
  ];

  return base
    .map((r) => ({
      ...r,
      xp: r.user_id === profile.id ? r.xp : Math.max(20, Math.round(r.xp * mult)),
      pushups: r.user_id === profile.id ? r.pushups : Math.max(4, Math.round(r.pushups * mult))
    }))
    .sort((a, b) => b.xp - a.xp);
}

export function Ranking({ profile }: Props) {
  const { t, lang } = useT();
  const [boardTab, setBoardTab] = useState<BoardTab>('players');
  const [period, setPeriod] = useState<Period>('all');
  const [rows, setRows] = useState<Row[]>([]);
  const [clanRows, setClanRows] = useState<ClanWarRow[]>([]);
  const [regionRows, setRegionRows] = useState<RegionWarRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (boardTab === 'clans') {
      setLoading(true);
      fetchClanWars().then((data) => {
        setClanRows(data);
        setLoading(false);
      });
    } else if (boardTab === 'cities' || boardTab === 'countries') {
      setLoading(true);
      fetchRegionWars(boardTab === 'countries' ? 'country' : 'city', profile, lang).then((data) => {
        setRegionRows(data);
        setLoading(false);
      });
    }
  }, [boardTab, lang, profile]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    async function load() {
      if (!configured) {
        if (!cancelled) {
          setRows(demoRows(profile, period));
          setLoading(false);
        }
        return;
      }
      try {
        const { data, error: rpcError } = await supabase.rpc('get_leaderboard', { p_period: period });
        if (rpcError) {
          if (!cancelled) {
            setRows([]);
            setError(t('ranking.loadError'));
          }
          return;
        }
        if (!cancelled) {
          const list = ((data as Row[] | null) ?? [])
            .filter((r) => !r.is_test)
            .map((r, i) => ({
              ...r,
              username: maskEmailLike(r.username, r.user_id, 'jangchi'),
              full_name: r.full_name?.includes('@') ? 'Jangchi' : r.full_name,
              avatar_id: r.user_id === profile.id ? (profile.avatar_id || r.avatar_id || 'cinder') : (r.avatar_id || FALLBACK_AVATARS[i % FALLBACK_AVATARS.length])
            }));
          setRows(list);
        }
      } catch {
        if (!cancelled) {
          setRows([]);
          setError(t('ranking.loadError'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [period, profile, t]);

  const top3 = rows.slice(0, 3);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            {t('ranking.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5">{t('ranking.subtitle')}</p>
        </div>

        {boardTab === 'players' && (
          <div className="inline-flex p-1 rounded-lg bg-[#111318] border border-white/[0.08] w-fit max-w-full overflow-x-auto no-scrollbar">
            {([
              { id: 'all', label: t('ranking.all') },
              { id: 'month', label: t('ranking.monthly') },
              { id: 'week', label: t('ranking.weekly') },
              { id: 'day', label: t('ranking.daily') }
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPeriod(item.id)}
                className={`px-3 sm:px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  period === item.id ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Category Switcher: Players · Clan Wars · City War · Country War */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {([
          { id: 'players', label: t('ranking.colPlayer'), Icon: Trophy },
          { id: 'clans', label: t('viral.tabClanWars'), Icon: Shield },
          { id: 'cities', label: t('viral.tabCityWars'), Icon: Flame },
          { id: 'countries', label: t('viral.tabCountryWars'), Icon: Globe2 }
        ] as const).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setBoardTab(id)}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
              boardTab === id
                ? 'bg-[#FF5C1A]/15 border-[#FF5C1A]/60 text-[#FF8047]'
                : 'bg-[#111318] border-white/[0.08] text-[#9398A6] hover:text-[#F5F2EB]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            {label}
          </button>
        ))}
      </div>

      {error && boardTab === 'players' && (
        <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 px-4 py-3 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* #3 CLAN WARS TABLE */}
      {boardTab === 'clans' && (
        <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-white/[0.07] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#EAB308]" />
              <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB] leading-none">
                {t('viral.clanWarsTitle')}
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#9398A6]">{t('viral.clanWarsBadge')}</span>
          </div>
          <div className="divide-y divide-white/[0.05]">
            {clanRows.map((c, idx) => (
              <div
                key={c.clan_id}
                className={`px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 ${
                  c.is_mine ? 'bg-[#FF5C1A]/10' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 text-center font-mono text-sm font-black shrink-0 ${
                      idx === 0 ? 'text-[#FDE047]' : idx === 1 ? 'text-[#CBD5E1]' : idx === 2 ? 'text-[#FB923C]' : 'text-[#6E7382]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="w-10 h-10 rounded-xl bg-[#1A1D28] border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                    {c.avatar_url ? (
                      <img src={c.avatar_url} alt={c.name} className="w-full h-full object-cover" />
                    ) : (
                      <Users className="w-4 h-4 text-[#FF8047]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-xl font-extrabold uppercase text-[#F5F2EB] leading-tight truncate">
                      {c.name}
                    </div>
                    <div className="font-mono text-[11px] text-[#9398A6]">
                      {c.members_count}/10 {t('viral.members')} · {c.total_xp.toLocaleString()} XP
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div className="text-sm sm:text-base font-black text-[#FF8047] tabular-nums">
                    {c.weekly_pushups.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#6E7382] uppercase">push-up</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* #4 CENTRAL ASIA CITY & COUNTRY WAR */}
      {(boardTab === 'cities' || boardTab === 'countries') && (
        <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-white/[0.07] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-[#38BDF8]" />
              <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB] leading-none">
                {boardTab === 'countries' ? t('viral.countryWarsTitle') : t('viral.cityWarsTitle')}
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#9398A6]">{t('viral.centralAsiaBadge')}</span>
          </div>
          <div className="divide-y divide-white/[0.05]">
            {regionRows.map((row, idx) => (
              <div
                key={row.key}
                className={`px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 ${
                  row.is_mine ? 'bg-[#38BDF8]/10' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 text-center font-mono text-sm font-black shrink-0 ${
                      idx === 0 ? 'text-[#FDE047]' : idx === 1 ? 'text-[#CBD5E1]' : idx === 2 ? 'text-[#FB923C]' : 'text-[#6E7382]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span className="text-2xl shrink-0">{row.country_flag}</span>
                  <div className="min-w-0">
                    <div className="font-display text-xl font-extrabold uppercase text-[#F5F2EB] leading-tight truncate">
                      {row.city ? `${row.city}` : row.country_name}
                      {row.is_mine && (
                        <span className="ml-2 text-[#38BDF8] font-mono text-[10px] font-bold">
                          ({t('common.you')})
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#9398A6] truncate">
                      {row.city ? `${row.country_name} · ` : ''}
                      {row.players_count} {t('viral.fighters')} · {row.total_xp.toLocaleString()} XP
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div className="text-sm sm:text-base font-black text-[#FF8047] tabular-nums">
                    {row.total_pushups.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#6E7382] uppercase">push-up</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top 3 Podium with Anime Avatars (Players Tab) */}
      {boardTab === 'players' && (
      <>
      {!loading && top3.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
          {top3.map((r, idx) => {
            const info = getLevelInfo(r.xp);
            const rank = getRank(info.level);
            const isFirst = idx === 0;
            const accent = idx === 0 ? '#EAB308' : idx === 1 ? '#CBD5E1' : '#D97706';

            return (
              <div
                key={r.user_id}
                className={`rounded-2xl bg-[#111318] border p-4 sm:p-6 flex md:flex-col items-center md:text-center gap-3.5 md:gap-0 ${
                  isFirst ? 'border-[#EAB308]/50' : 'border-white/[0.08]'
                }`}
              >
                <div className="relative shrink-0 md:mb-3">
                  <AvatarCircle avatarId={r.avatar_id} size="lg" selected={isFirst} />
                  <span
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-[#111318] flex items-center justify-center"
                    style={{ backgroundColor: accent, color: '#09090B' }}
                  >
                    {isFirst ? <Crown className="w-3.5 h-3.5" /> : <Trophy className="w-3 h-3" />}
                  </span>
                </div>
                <div className="min-w-0 flex-1 md:w-full text-left md:text-center">
                  <div className="font-mono text-[11px] sm:text-xs uppercase tracking-wider" style={{ color: accent }}>
                    #{idx + 1} · {rank.tier}
                  </div>
                  <div className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#F5F2EB] mt-0.5 leading-tight truncate">
                    {r.full_name}
                  </div>
                  <div className="font-mono text-[11px] sm:text-xs text-[#9398A6] truncate">
                    @{r.username}
                    {formatPlayerLocation(r.country, r.city, lang) ? ` · ${formatPlayerLocation(r.country, r.city, lang)}` : ''}
                  </div>
                  <div className="mt-2.5 md:mt-4 pt-2.5 md:pt-4 border-t border-white/[0.06] w-full grid grid-cols-2 gap-2 font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] text-[#6E7382]">XP</div>
                      <div className="text-sm sm:text-base font-bold text-[#FF8047] whitespace-nowrap">{r.xp.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#6E7382]">{t('ranking.colPushups')}</div>
                      <div className="text-sm sm:text-base font-bold text-[#F5F2EB] whitespace-nowrap">{r.pushups.toLocaleString()}</div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Table */}
      <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-[#6E7382]">
                <th className="py-3 px-3 sm:px-5 w-8">#</th>
                <th className="py-3 px-2 sm:px-4">{t('ranking.colPlayer')}</th>
                <th className="py-3 px-2 sm:px-4 text-right sm:text-left whitespace-nowrap">{t('ranking.colLevel')}</th>
                <th className="hidden sm:table-cell py-3 px-4 text-right whitespace-nowrap">{t('ranking.colPushups')}</th>
                <th className="py-3 pl-3 pr-4 sm:pr-6 text-right whitespace-nowrap">XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={5} className="py-4 px-4">
                        <div className="h-5 rounded bg-white/[0.05] animate-pulse" />
                      </td>
                    </tr>
                  ))
                : rows.map((r, idx) => {
                    const me = r.user_id === profile.id;
                    const lvl = getLevelInfo(r.xp).level;
                    return (
                      <tr
                        key={r.user_id}
                        className={`transition-colors ${me ? 'bg-[#FF5C1A]/10' : 'hover:bg-white/[0.02]'}`}
                      >
                        <td className="py-2.5 sm:py-3.5 px-3 sm:px-5 font-mono text-xs sm:text-sm font-bold tabular-nums text-[#9398A6]">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 sm:py-3 px-2 sm:px-4 max-w-[165px] sm:max-w-none">
                          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                            <AvatarCircle avatarId={r.avatar_id} size="sm" selected={me} className="shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold text-xs sm:text-sm text-[#F5F2EB] truncate">
                                {r.full_name}{' '}
                                {me && (
                                  <span className="text-[#FF8047] font-mono text-[10px] sm:text-xs">
                                    ({t('common.you')})
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[10px] sm:text-xs text-[#6E7382] truncate">
                                @{r.username}
                                {formatPlayerLocation(r.country, r.city, lang) ? ` · ${formatPlayerLocation(r.country, r.city, lang)}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 sm:py-3.5 px-2 sm:px-4 font-mono text-[11px] sm:text-xs text-[#C4C8D4] tabular-nums whitespace-nowrap text-right sm:text-left">
                          LVL {lvl}
                        </td>
                        <td className="hidden sm:table-cell py-3.5 px-4 font-mono text-sm text-[#F5F2EB] text-right tabular-nums whitespace-nowrap">
                          {r.pushups.toLocaleString()}
                        </td>
                        <td className="py-2.5 sm:py-3.5 pl-3 pr-4 sm:pr-6 font-mono text-xs sm:text-sm font-bold text-[#FF8047] text-right tabular-nums whitespace-nowrap">
                          {r.xp.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
