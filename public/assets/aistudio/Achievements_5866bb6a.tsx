import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import { fetchUserAchievements } from '../lib/data';
import { ACHIEVEMENTS } from '../achievements';
import { useT } from '../i18n';
import { TrophyIcon, CheckIcon, LockIcon } from '../components/Icons';

interface Props {
  profile: Profile;
}

export function Achievements({ profile: _profile }: Props) {
  const { t } = useT();
  const [achIds, setAchIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUserAchievements().then((a) => {
      setAchIds(a);
      setLoading(false);
    });
  }, []);

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">
          <TrophyIcon size={26} className="mr-2 text-orange" />
          {t('achievements.title')}
        </div>
        <div className="page-sub">{achIds.length} / {ACHIEVEMENTS.length} {t('achievements.unlocked')}</div>
      </div>
      <div className="card">
        {loading && <div className="text-dim small">Yuklanmoqda...</div>}
        <div className="ach-grid">
          {ACHIEVEMENTS.map((a) => (
            <div key={a.id} className={`ach ${achIds.includes(a.id) ? '' : 'locked'}`}>
              <span className="emoji">{a.emoji}</span>
              <span className="title">{a.title}</span>
              {achIds.includes(a.id)
                ? <span className="badge badge-green tiny"><CheckIcon size={14} className="mr-1" />Ochiq</span>
                : <span className="badge badge-muted tiny"><LockIcon size={14} className="mr-1" />Yopiq</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
