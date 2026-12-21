import type { Page } from '../App';
import type { Wallet } from '../lib/wallet';
import { CurrencyIcon } from './CurrencyIcon';
import { useT } from '../i18n';

interface Props {
  page: Page;
  onNavigate: (p: Page) => void;
  isAdmin: boolean;
  wallet: Wallet | null;
}

const ITEMS: { id: Page; key: string; icon: string }[] = [
  { id: 'home', key: 'nav.home', icon: '🏠' },
  { id: 'battles', key: 'nav.battles', icon: '⚔️' },
  { id: 'ranking', key: 'nav.ranking', icon: '📊' },
  { id: 'duels', key: 'nav.duels', icon: '🤝' },
  { id: 'shop', key: 'nav.shop', icon: '🛒' },
  { id: 'battlepass', key: 'nav.battlepass', icon: '🎖️' },
  { id: 'profile', key: 'nav.profile', icon: '👤' }
];

export function Sidebar({ page, onNavigate, isAdmin, wallet }: Props) {
  const { t } = useT();
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-badge">P</div>
        <div className="brand-text">
          <span className="title">PUSHUP LEGENDS</span>
          <span className="slogan">{t('brand.slogan')}</span>
        </div>
      </div>
      <div className="sidebar-wallet">
        <CurrencyIcon size={26} />
        <div>
          <div className="amount">{wallet?.balance ?? 0}</div>
          <div className="label">YADRO</div>
        </div>
      </div>
      {ITEMS.map((it) => (
        <button
          key={it.id}
          className={`nav-item ${page === it.id ? 'active' : ''}`}
          onClick={() => onNavigate(it.id)}
        >
          <span className="icon">{it.icon}</span>
          {t(it.key)}
        </button>
      ))}
      <button
        className={`nav-item ${page === 'missions' ? 'active' : ''}`}
        onClick={() => onNavigate('missions')}
      >
        <span className="icon">🎯</span>
        {t('nav.missions')}
      </button>
      <button
        className={`nav-item ${page === 'achievements' ? 'active' : ''}`}
        onClick={() => onNavigate('achievements')}
      >
        <span className="icon">🏆</span>
        {t('nav.achievements')}
      </button>
      <div className="sidebar-spacer" />
      {isAdmin && (
        <button
          className={`nav-item ${page === 'admin' ? 'active' : ''}`}
          onClick={() => onNavigate('admin')}
        >
          <span className="icon">🛡️</span>
          {t('nav.admin')}
        </button>
      )}
    </aside>
  );
}
