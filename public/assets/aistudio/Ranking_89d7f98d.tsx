import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import { supabase } from '../lib/supabase';
import { EmptyState } from '../components/EmptyState';
import { useT } from '../i18n';
import { TrophyIcon, MedalIcon, StarIcon } from '../components/Icons';

interface Props {
  profile: Profile;
}

interface LBRow {
  username: string;
  xp: number;
  level: number;
}

export function Ranking({ profile }: Props) {
  const { t } = useT();
  const [tab, setTab] = useState<'all' | 'weekly'>('all');
  const [rows, setRows] = useState<LBRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    supabase
      .rpc('get_leaderboard', { p_period: tab })
      .then(({ data }) => {
        setRows((data as LBRow[] | null) ?? []);
        setLoading(false);
      });
  }, [tab]);

  return (
    <div className="page grain">
      <div className="page-head mb-24">
        <div className="page-title">
          <TrophyIcon size={28} className="mr-2 text-orange" />
          {t('ranking.title')}
        </div>
        <div className="page-sub">{t('ranking.subtitle')}</div>
      </div>

      <div className="tabs-premium mb-18">
        <button className={`tab ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>{t('ranking.all')}</button>
        <button className={`tab ${tab === 'weekly' ? 'active' : ''}`} onClick={() => setTab('weekly')}>{t('ranking.weekly')}</button>
      </div>

      <div className="col gap-0">
        {loading && (
          <div className="col gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="lb-row premium">
                <div className="skeleton" style={{ width: 28, height: 18, borderRadius: 4 }} />
                <div className="skeleton" style={{ width: '40%', height: 16, borderRadius: 4 }} />
                <div className="skeleton" style={{ width: 50, height: 16, borderRadius: 4, marginLeft: 'auto' }} />
                <div className="skeleton" style={{ width: 40, height: 14, borderRadius: 4 }} />
              </div>
            ))}
          </div>
        )}
        {!loading && rows.length === 0 && (
          <div className="section-panel">
            <EmptyState emoji="📊" title={t('ranking.empty')} sub={t('ranking.emptySub')} />
          </div>
        )}
        {rows.map((r, i) => {
          const rankClass = i === 0 ? 'top1' : i === 1 ? 'top2' : i === 2 ? 'top3' : '';
          const me = r.username === profile.username;
          const showMedal = i < 3;
          return (
            <div key={r.username} className={`lb-row premium ${me ? 'me gold' : ''}`}>
              <span className={`lb-rank ${rankClass}`}>
                {showMedal ? <MedalIcon size={20} /> : i + 1}
              </span>
              <span className="lb-user">
                {r.username}
                {me && (
                  <span className="badge badge-orange ml-2 tiny">
                    <StarIcon size={12} className="mr-1" /> SIZ
                  </span>
                )}
              </span>
              <span className="lb-xp font-bold">{r.xp.toLocaleString()} XP</span>
              <span className="lb-level text-dim">{r.level}-daraja</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
