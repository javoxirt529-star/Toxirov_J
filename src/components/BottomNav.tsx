import { useState } from 'react';
import {
  Home,
  Swords,
  ShoppingBag,
  Award,
  MoreHorizontal,
  Users,
  BarChart3,
  Gift,
  Target,
  Trophy,
  User,
  Shield,
  Flag,
  X
} from 'lucide-react';
import type { Page } from '../App';
import { useT } from '../i18n';

interface Props {
  page: Page;
  onNavigate: (p: Page) => void;
  isAdmin: boolean;
}

const MAIN_TABS: { id: Page; key: string; Icon: typeof Home }[] = [
  { id: 'home', key: 'nav.home', Icon: Home },
  { id: 'battles', key: 'nav.battles', Icon: Swords },
  { id: 'duels', key: 'nav.duels', Icon: Users },
  { id: 'shop', key: 'nav.shop', Icon: ShoppingBag }
];

const MORE_ITEMS: { id: Page; key: string; Icon: typeof Home }[] = [
  { id: 'clans', key: 'nav.clans', Icon: Flag },
  { id: 'ranking', key: 'nav.ranking', Icon: BarChart3 },
  { id: 'battlepass', key: 'nav.battlepass', Icon: Award },
  { id: 'dailyrewards', key: 'nav.dailyrewards', Icon: Gift },
  { id: 'missions', key: 'nav.missions', Icon: Target },
  { id: 'achievements', key: 'nav.achievements', Icon: Trophy },
  { id: 'profile', key: 'nav.profile', Icon: User }
];

export function BottomNav({ page, onNavigate, isAdmin }: Props) {
  const { t } = useT();
  const [open, setOpen] = useState(false);

  const isMoreActive = !MAIN_TABS.some((tab) => tab.id === page);

  const go = (p: Page) => {
    onNavigate(p);
    setOpen(false);
  };

  return (
    <>
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0D0E12]/95 border-t border-white/[0.08] pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)] backdrop-blur-sm"
        aria-label="Mobil navigatsiya"
      >
        <div className="grid grid-cols-5 h-[62px]">
          {MAIN_TABS.map(({ id, key, Icon }) => {
            const active = page === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                className={`min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] leading-tight font-medium transition-colors ${
                  active ? 'text-[#FF5C1A]' : 'text-[#9398A6]'
                }`}
              >
                <Icon className="w-[19px] h-[19px] shrink-0" />
                <span className="truncate w-full text-center px-0.5">{t(key)}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={`min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] leading-tight font-medium transition-colors ${
              isMoreActive ? 'text-[#FF5C1A]' : 'text-[#9398A6]'
            }`}
          >
            <MoreHorizontal className="w-[19px] h-[19px] shrink-0" />
            <span className="truncate w-full text-center px-0.5">{t('common.menu')}</span>
          </button>
        </div>
      </nav>

      {open && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/75 flex items-end" onClick={() => setOpen(false)}>
          <div
            className="w-full max-h-[85dvh] overflow-y-auto bg-[#111318] border-t border-white/10 rounded-t-2xl p-4 sm:p-5 pl-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))] pb-[calc(1.25rem+var(--safe-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3.5">
              <span className="font-display text-xl sm:text-2xl font-bold uppercase text-[#F5F2EB]">{t('common.sections')}</span>
              <button
                type="button"
                aria-label={t('common.close')}
                onClick={() => setOpen(false)}
                className="p-2 rounded-lg text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.05]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MORE_ITEMS.map(({ id, key, Icon }) => {
                const active = page === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => go(id)}
                    className={`min-w-0 flex items-center gap-2.5 p-3 rounded-xl border text-[13px] font-medium text-left transition-colors ${
                      active
                        ? 'bg-[#FF5C1A]/12 border-[#FF5C1A]/40 text-[#F5F2EB]'
                        : 'bg-[#171A22] border-white/[0.07] text-[#9398A6] hover:text-[#F5F2EB]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF5C1A]' : ''}`} />
                    <span className="leading-tight line-clamp-2">{t(key)}</span>
                  </button>
                );
              })}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => go('admin')}
                  className={`flex items-center gap-2.5 p-3 rounded-xl border text-[13px] font-medium text-left transition-colors col-span-2 ${
                    page === 'admin'
                      ? 'bg-[#FF5C1A]/12 border-[#FF5C1A]/40 text-[#F5F2EB]'
                      : 'bg-[#171A22] border-white/[0.07] text-[#9398A6] hover:text-[#F5F2EB]'
                  }`}
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>{t('nav.admin')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
