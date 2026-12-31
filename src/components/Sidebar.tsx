import {
  Home,
  Swords,
  BarChart3,
  Users,
  ShoppingBag,
  Award,
  Gift,
  Target,
  Trophy,
  User,
  Shield,
  Flag
} from 'lucide-react';
import type { Page, Profile } from '../App';
import type { Wallet } from '../lib/wallet';
import { getLevelInfo } from '../levels';
import { CurrencyIcon } from './CurrencyIcon';
import { BrandCrest } from './BrandCrest';
import { AvatarCircle } from './AvatarCircle';
import { useT } from '../i18n';
import type { Lang } from '../i18n/translations';

interface Props {
  page: Page;
  onNavigate: (p: Page) => void;
  isAdmin: boolean;
  wallet: Wallet | null;
  profile: Profile;
}

const PRIMARY_ITEMS: { id: Page; key: string; Icon: typeof Home }[] = [
  { id: 'home', key: 'nav.home', Icon: Home },
  { id: 'battles', key: 'nav.battles', Icon: Swords },
  { id: 'duels', key: 'nav.duels', Icon: Users },
  { id: 'clans', key: 'nav.clans', Icon: Flag },
  { id: 'ranking', key: 'nav.ranking', Icon: BarChart3 },
  { id: 'shop', key: 'nav.shop', Icon: ShoppingBag }
];

const PROGRESS_ITEMS: { id: Page; key: string; Icon: typeof Home }[] = [
  { id: 'battlepass', key: 'nav.battlepass', Icon: Award },
  { id: 'dailyrewards', key: 'nav.dailyrewards', Icon: Gift },
  { id: 'missions', key: 'nav.missions', Icon: Target },
  { id: 'achievements', key: 'nav.achievements', Icon: Trophy },
  { id: 'profile', key: 'nav.profile', Icon: User }
];

export function Sidebar({ page, onNavigate, isAdmin, wallet, profile }: Props) {
  const { t, lang, setLang } = useT();
  const lvl = getLevelInfo(profile.xp).level;

  const renderLink = (item: { id: Page; key: string; Icon: typeof Home }) => {
    const active = page === item.id;
    const Icon = item.Icon;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onNavigate(item.id)}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
          active
            ? 'bg-[#FF5C1A]/12 text-[#F5F2EB]'
            : 'text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.04]'
        }`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF5C1A]' : 'text-[#6E7382]'}`} />
        <span className="truncate">{t(item.key)}</span>
      </button>
    );
  };

  return (
    <aside className="hidden lg:flex flex-col w-[248px] shrink-0 bg-[#0D0E12] border-r border-white/[0.07] h-dvh sticky top-0 px-4 py-4 select-none overflow-y-auto">
      {/* Brand */}
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="flex items-center gap-3 px-2 mb-4 text-left shrink-0"
      >
        <BrandCrest size={32} />
        <span className="font-display text-2xl font-extrabold uppercase tracking-wide text-[#F5F2EB] leading-none whitespace-nowrap">
          Pushup Legends
        </span>
      </button>

      {/* Compact Player Card */}
      <button
        type="button"
        onClick={() => onNavigate('profile')}
        className="mb-3 w-full px-3 py-2.5 rounded-xl bg-[#14161D] hover:bg-[#1B1E28] border border-white/[0.08] flex items-center gap-3 text-left transition-colors shrink-0 cursor-pointer"
      >
        <AvatarCircle avatarId={profile.avatar_id} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-[#F5F2EB] truncate leading-tight">
            {profile.full_name}
          </div>
          <div className="text-[11px] font-mono text-[#EAB308] tabular-nums">
            LVL {lvl}
          </div>
        </div>
      </button>

      {/* Wallet readout */}
      <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#14161D] border border-white/[0.07] flex items-center gap-3 shrink-0">
        <CurrencyIcon size={22} />
        <div className="min-w-0">
          <div className="font-mono text-base font-bold text-[#F5F2EB] tabular-nums leading-tight">
            {(wallet?.balance ?? 0).toLocaleString()}
          </div>
          <div className="text-[10px] font-mono text-[#9398A6] tracking-wider">YADRO</div>
        </div>
      </div>

      {/* Prominent Admin button when signed in as verified owner */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => onNavigate('admin')}
          className={`mb-3 w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
            page === 'admin'
              ? 'bg-[#FF5C1A] text-[#09090B] border-[#FF5C1A]'
              : 'bg-[#FF5C1A]/12 text-[#FF8047] border-[#FF5C1A]/35 hover:bg-[#FF5C1A]/20'
          }`}
        >
          <Shield className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('nav.admin')}</span>
        </button>
      )}

      {/* Navigation */}
      <nav className="flex flex-col gap-0.5 shrink-0" aria-label={t('nav.groupArena')}>
        <div className="px-3 pb-1 text-[11px] font-mono text-[#6E7382] tracking-wider">{t('nav.groupArena')}</div>
        {PRIMARY_ITEMS.map(renderLink)}
      </nav>

      <div className="my-3 h-px bg-white/[0.06] shrink-0" />

      <nav className="flex flex-col gap-0.5 shrink-0" aria-label={t('nav.groupProgress')}>
        <div className="px-3 pb-1 text-[11px] font-mono text-[#6E7382] tracking-wider">{t('nav.groupProgress')}</div>
        {PROGRESS_ITEMS.map(renderLink)}
      </nav>

      <div className="flex-1 min-h-3" />

      <div className="pt-3 border-t border-white/[0.06] shrink-0">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#14161D] border border-white/[0.06]" role="group" aria-label={t('profile.language')}>
          {(['uz', 'ru', 'en'] as Lang[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={`py-1 rounded text-[11px] font-mono font-bold uppercase transition-colors ${
                lang === code
                  ? 'bg-[#FF5C1A] text-[#09090B]'
                  : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
