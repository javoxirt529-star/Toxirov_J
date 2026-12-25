import { useEffect, useState } from 'react';
import { Crown, Trophy } from 'lucide-react';
import type { Profile } from '../App';
import { supabase, configured } from '../lib/supabase';
import { getLevelInfo, getRank } from '../levels';
import { AvatarCircle } from '../components/AvatarCircle';
import { useT } from '../i18n';

interface Row {
  user_id: string;
  username: string;
  full_name: string;
  xp: number;
  pushups: number;
  completed_count?: number;
  avatar_id?: string | null;
}

type Period = 'all' | 'week' | 'day';

interface Props {
  profile: Profile;
}

const FALLBACK_AVATARS = ['phoenix', 'kitsune', 'spark', 'zephyr', 'toxin', 'cinder'];

function demoRows(profile: Profile, period: Period): Row[] {
  const mult = period === 'day' ? 0.08 : period === 'week' ? 0.32 : 1;
  const base: Row[] = [
    { user_id: 'r1', username: 'temur_apex', full_name: 'Temur Qodirov', xp: 14800, pushups: 2420, completed_count: 19, avatar_id: 'phoenix' },
    { user_id: 'r2', username: 'bekzod_iron', full_name: 'Bekzod Alimov', xp: 11250, pushups: 1840, completed_count: 15, avatar_id: 'kitsune' },
    { user_id: 'r3', username: 'sardor_fit', full_name: 'Sardor Karimov', xp: 8960, pushups: 1410, completed_count: 12, avatar_id: 'spark' },
    { user_id: 'r4', username: 'dilshod_pro', full_name: 'Dilshod Ergashev', xp: 6420, pushups: 980, completed_count: 9, avatar_id: 'zephyr' },
    { user_id: 'r5', username: 'aziz_titan', full_name: 'Azizbek Normurodov', xp: 4100, pushups: 620, completed_count: 7, avatar_id: 'sol' },
    {
      user_id: profile.id,
      username: profile.username,
      full_name: profile.full_name,
      xp: profile.xp,
      pushups: profile.pushups,
      completed_count: profile.completed.length,
      avatar_id: profile.avatar_id || 'cinder'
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
  const { t } = useT();
  const [period, setPeriod] = useState<Period>('all');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
          const list = ((data as Row[] | null) ?? []).map((r, i) => ({
            ...r,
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            {t('ranking.title')}
          </h1>
          <p className="text-sm text-[#9398A6] mt-2">{t('ranking.subtitle')}</p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-[#111318] border border-white/[0.08] w-fit">
          {([
            { id: 'all', label: t('ranking.all') },
            { id: 'week', label: t('ranking.weekly') },
            { id: 'day', label: t('ranking.daily') }
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPeriod(item.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                period === item.id ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 px-4 py-3 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Top 3 Podium with Anime Avatars */}
      {!loading && top3.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {top3.map((r, idx) => {
            const info = getLevelInfo(r.xp);
            const rank = getRank(info.level);
            const isFirst = idx === 0;
            const accent = idx === 0 ? '#EAB308' : idx === 1 ? '#CBD5E1' : '#D97706';

            return (
              <div
                key={r.user_id}
                className={`rounded-2xl bg-[#111318] border p-6 flex flex-col items-center text-center ${
                  isFirst ? 'border-[#EAB308]/50' : 'border-white/[0.08]'
                }`}
              >
                <div className="relative mb-3">
                  <AvatarCircle avatarId={r.avatar_id} size="lg" selected={isFirst} />
                  <span
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-[#111318] flex items-center justify-center"
                    style={{ backgroundColor: accent, color: '#09090B' }}
                  >
                    {isFirst ? <Crown className="w-3.5 h-3.5" /> : <Trophy className="w-3 h-3" />}
                  </span>
                </div>
                <div className="font-mono text-xs uppercase tracking-wider" style={{ color: accent }}>
                  #{idx + 1} · {rank.tier}
                </div>
                <div className="font-display text-3xl font-extrabold uppercase text-[#F5F2EB] mt-1 leading-tight">
                  {r.full_name}
                </div>
                <div className="font-mono text-xs text-[#9398A6]">@{r.username}</div>
                <div className="mt-4 pt-4 border-t border-white/[0.06] w-full grid grid-cols-2 gap-2 font-mono tabular-nums">
                  <div>
                    <div className="text-[10px] text-[#6E7382]">XP</div>
                    <div className="text-base font-bold text-[#FF8047]">{r.xp.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#6E7382]">{t('ranking.colPushups')}</div>
                    <div className="text-base font-bold text-[#F5F2EB]">{r.pushups.toLocaleString()}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Table */}
      <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] text-[11px] font-mono uppercase tracking-wider text-[#6E7382]">
                <th className="py-3.5 px-5">#</th>
                <th className="py-3.5 px-4">{t('ranking.colPlayer')}</th>
                <th className="py-3.5 px-4">{t('ranking.colLevel')}</th>
                <th className="py-3.5 px-4 text-right">{t('ranking.colPushups')}</th>
                <th className="py-3.5 px-5 text-right">XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={5} className="py-4 px-5">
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
                        <td className="py-3.5 px-5 font-mono text-sm font-bold tabular-nums text-[#9398A6]">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <AvatarCircle avatarId={r.avatar_id} size="sm" selected={me} />
                            <div>
                              <div className="font-semibold text-sm text-[#F5F2EB]">
                                {r.full_name}{' '}
                                {me && (
                                  <span className="text-[#FF8047] font-mono text-xs">
                                    ({t('common.you')})
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-xs text-[#6E7382]">@{r.username}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-[#C4C8D4] tabular-nums">
                          LVL {lvl}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-sm text-[#F5F2EB] text-right tabular-nums">
                          {r.pushups.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-5 font-mono text-sm font-bold text-[#FF8047] text-right tabular-nums">
                          {r.xp.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
