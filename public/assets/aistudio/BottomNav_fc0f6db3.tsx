import type { Page } from '../App';
import { useT } from '../i18n';

interface Props {
  page: Page;
  onNavigate: (p: Page) => void;
}

const ITEMS: { id: Page; key: string; icon: string }[] = [
  { id: 'home', key: 'nav.home', icon: '🏠' },
  { id: 'battles', key: 'nav.battles', icon: '⚔️' },
  { id: 'ranking', key: 'nav.ranking', icon: '📊' },
  { id: 'duels', key: 'nav.duels', icon: '🤝' },
  { id: 'shop', key: 'nav.shop', icon: '🛒' },
  { id: 'battlepass', key: 'nav.battlepass', icon: '🎖️' },
  { id: 'dailyrewards', key: 'nav.dailyrewards', icon: '🎁' },
  { id: 'profile', key: 'nav.profile', icon: '👤' }
];

export function BottomNav({ page, onNavigate }: Props) {
  const { t } = useT();
  return (
    <nav className="bottom-nav">
      <div className="bottom-nav-inner">
        {ITEMS.map((it) => (
          <button
            key={it.id}
            className={`bn-item ${page === it.id ? 'active' : ''}`}
            onClick={() => onNavigate(it.id)}
          >
            <span className="icon">{it.icon}</span>
            <span>{t(it.key)}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
