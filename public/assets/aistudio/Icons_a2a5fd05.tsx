import { forwardRef, SVGProps } from 'react';

/* ============================================================
   PUSHUP LEGENDS - Custom SVG Icon Library
   Dark fantasy theme with orange/gold accents
   All icons are 24x24 viewBox, scale via size prop
   ============================================================ */

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

const createIcon = (content: React.ReactNode) =>
  forwardRef<SVGSVGElement, IconProps>(({ size = 24, className = '', ...props }, ref) => (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <g>{content}</g>
    </svg>
  ));

// Navigation Icons
export const HomeIcon = createIcon(<><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></>);
export const BattleIcon = createIcon(<><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></>);
export const RankingIcon = createIcon(<><path d="M3 18h18"/><path d="M3 12h18"/><path d="M3 6h18"/></>);
export const DuelsIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M12 2v20"/><path d="M2 12h20"/></>);
export const ShopIcon = createIcon(<><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></>);
export const ProfileIcon = createIcon(<><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>);
export const MissionsIcon = createIcon(<><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>);
export const AchievementsIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M9 12l2 2 4-4"/></>);
export const BattlePassIcon = createIcon(<><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/><path d="M12 2v20"/><path d="M17 7l-5 5 5 5"/></>);
export const AdminIcon = createIcon(<><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></>);
export const SettingsIcon = createIcon(<><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></>);
export const LogoutIcon = createIcon(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></>);

// Action Icons
export const PlusIcon = createIcon(<><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>);
export const MinusIcon = createIcon(<><line x1="5" y1="12" x2="19" y2="12"/></>);
export const CheckIcon = createIcon(<><polyline points="20 6 9 17 4 12"/></>);
export const XIcon = createIcon(<><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>);
export const ArrowRightIcon = createIcon(<><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>);
export const ArrowLeftIcon = createIcon(<><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></>);
export const ArrowUpIcon = createIcon(<><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></>);
export const ArrowDownIcon = createIcon(<><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></>);
export const ChevronRightIcon = createIcon(<><polyline points="9 18 15 12 9 6"/></>);
export const ChevronLeftIcon = createIcon(<><polyline points="15 18 9 12 15 6"/></>);
export const ChevronDownIcon = createIcon(<><polyline points="6 9 12 15 18 9"/></>);
export const RefreshIcon = createIcon(<><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></>);
export const DownloadIcon = createIcon(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>);
export const UploadIcon = createIcon(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></>);
export const SearchIcon = createIcon(<><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>);
export const FilterIcon = createIcon(<><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></>);
export const MenuIcon = createIcon(<><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></>);
export const CloseIcon = createIcon(<><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>);

// Game Icons
export const PushupIcon = createIcon(<><path d="M12 2C8 2 5 5 5 9c0 3 2 5.5 5 8 3-2.5 5-5 5-8 0-4-3-7-7-7z"/><path d="M8 12h8"/><path d="M10 9h4"/><path d="M11 15h2"/></>);
export const BossIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M12 8v8"/><path d="M8 12h8"/><path d="M12 4v2"/><path d="M12 18v2"/><path d="M4 12h2"/><path d="M18 12h2"/></>);
export const XPIcon = createIcon(<><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/><path d="M12 22V12"/><path d="M22 15.5V8.5"/><path d="M2 15.5V8.5"/></>);
export const CoinIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M12 6v12"/><path d="M6 12h12"/></>);
export const CrystalIcon = createIcon(<><path d="M12 2L3 7v10l9 5 9-5V7z"/><path d="M12 22V12"/><path d="M3 7l9-5 9 5"/></>);
export const FlameIcon = createIcon(<><path d="M8.5 14.5A2.5 2.5 0 0 1 11 12c0-1.38-.5-2.5-1-3.5.5-.5 1-1 1.5-1.5A2.5 2.5 0 0 1 15 8c0 1.38.5 2.5 1 3.5-.5.5-1 1-1.5 1.5A2.5 2.5 0 0 1 11 12c0 1.38-.5 2.5-1 3.5.5.5 1 1 1.5 1.5A2.5 2.5 0 0 1 8.5 14.5z"/></>);
export const StarIcon = createIcon(<><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>);
export const SparklesIcon = createIcon(<><path d="M17.5 10.5l2 2-1.41 1.41L17.5 13.33l-2 2-1.41-1.41L15.59 13l-2-2 1.41-1.41L14.18 10.5l2-2z"/><path d="M13.5 2l1.41 1.41L14.92 2l2-2-1.41-1.41L13.5 0l-2 2-1.41-1.41L8.08 0l2 2-1.41 1.41L8.08 4l2 2z"/><path d="M6 15l-2 2-1.41-1.41L2.59 15l2-2 1.41 1.41L4.18 13l-2-2 1.41-1.41L6 11l2-2z"/></>);
export const TrophyIcon = createIcon(<><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H15a2.5 2.5 0 0 1 0 5H13"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H3a2.5 2.5 0 0 0 0-5H4.5"/><path d="M4 22h16"/><path d="M8 14v8"/><path d="M16 14v8"/></>);
export const MedalIcon = createIcon(<><circle cx="12" cy="12" r="8"/><path d="M12 8v8"/><path d="M8 12h8"/></>);

// Progress Icons
export const ProgressIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></>);
export const TargetIcon = createIcon(<><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>);
export const ChartIcon = createIcon(<><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></>);
export const TrendingUpIcon = createIcon(<><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></>);

// Social Icons
export const UserIcon = createIcon(<><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>);
export const UsersIcon = createIcon(<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>);
export const ShareIcon = createIcon(<><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></>);
export const HeartIcon = createIcon(<><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></>);
export const MessageIcon = createIcon(<><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></>);
export const BellIcon = createIcon(<><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></>);
export const BellOffIcon = createIcon(<><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><line x1="1" y1="1" x2="23" y2="23"/></>);

// Status Icons
export const LockIcon = createIcon(<><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></>);
export const UnlockIcon = createIcon(<><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></>);
export const ShieldIcon = createIcon(<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>);
export const AlertIcon = createIcon(<><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>);
export const CheckCircleIcon = createIcon(<><circle cx="12" cy="12" r="10"/><polyline points="16 8 12 12 8 8"/></>);
export const XCircleIcon = createIcon(<><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></>);
export const AlertCircleIcon = createIcon(<><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>);
export const InfoIcon = createIcon(<><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></>);

// Rarity Icons
export const CommonIcon = createIcon(<><circle cx="12" cy="12" r="10"/></>);
export const RareIcon = createIcon(<><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/></>);
export const EpicIcon = createIcon(<><path d="M12 2L3 7v10l9 5 9-5V7z"/><path d="M12 22V12"/><path d="M3 7l9-5 9 5"/></>);
export const LegendaryIcon = createIcon(<><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 2 12v20"/><path d="M21 12.79A9 9 0 0 1 11.21 3"/></>);
export const MythicIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M12 2v20"/><path d="M2 12h20"/><path d="M4.93 4.93l14.14 14.14"/><path d="M19.07 4.93l-14.14 14.14"/></>);

// Equipment Icons
export const SwordIcon = createIcon(<><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/><line x1="19" y1="13" x2="21" y2="11"/></>);
export const ShieldAltIcon = createIcon(<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>);
export const HelmetIcon = createIcon(<><path d="M12 3v2"/><path d="M5 9h14"/><path d="M7 9v12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V9"/></>);
export const ChestIcon = createIcon(<><path d="M21 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v3"/><path d="M3 8v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8"/><line x1="12" y1="3" x2="12" y2="8"/></>);
export const BootsIcon = createIcon(<><path d="M4 16v-4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M8 12V4"/><path d="M16 12V4"/></>);
export const GlovesIcon = createIcon(<><path d="M7 4v16"/><path d="M17 4v16"/><path d="M3 8h20"/><path d="M5 12h14"/><path d="M7 16h10"/></>);

// Utility Icons
export const ClockIcon = createIcon(<><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>);
export const CalendarIcon = createIcon(<><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>);
export const KeyIcon = createIcon(<><path d="M15.5 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z"/><path d="M12 9v11"/><path d="M8 17h8"/><path d="M8 13h8"/></>);
export const GiftIcon = createIcon(<><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></>);
export const BagIcon = createIcon(<><path d="M6 3h12"/><path d="M10 3v18"/><path d="M14 3v18"/><path d="M4 9h16"/><path d="M4 15h16"/></>);
export const GlobeIcon = createIcon(<><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></>);
export const WifiIcon = createIcon(<><path d="M5 13a10 10 0 0 1 14 0"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></>);
export const WifiOffIcon = createIcon(<><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06a10 10 0 0 1 3.28 6.94"/><path d="M5 13a10 10 0 0 1 7.32-7.12"/><line x1="12" y1="20" x2="12.01" y2="20"/></>);

// Difficulty Icons
export const DifficultyEasyIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/></>);
export const DifficultyMediumIcon = createIcon(<><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/><path d="M12 22V12"/><path d="M22 15.5V8.5"/><path d="M2 15.5V8.5"/></>);
export const DifficultyHardIcon = createIcon(<><path d="M12 2L3 7v10l9 5 9-5V7z"/><path d="M12 22V12"/><path d="M3 7l9-5 9 5"/></>);
export const DifficultyExtremeIcon = createIcon(<><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z"/><path d="M11 10h4"/><path d="M11 14h4"/></>);
export const DifficultyLegendaryIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M12 2v20"/><path d="M2 12h20"/><path d="M4.93 4.93l14.14 14.14"/><path d="M19.07 4.93l-14.14 14.14"/></>);

// Categories
export const CategoryPushupsIcon = createIcon(<><path d="M12 2C8 2 5 5 5 9c0 3 2 5.5 5 8 3-2.5 5-5 5-8 0-4-3-7-7-7z"/><path d="M8 12h8"/><path d="M10 9h4"/><path d="M11 15h2"/></>);
export const CategoryBossesIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M12 8v8"/><path d="M8 12h8"/></>);
export const CategoryStreakIcon = createIcon(<><path d="M17 18a5 5 0 0 0-10 0"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M17.66 17.66l1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M6.34 17.66l-1.41 1.41"/><path d="M19.07 4.93l-1.41 1.41"/></>);
export const CategoryDuelIcon = createIcon(<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M8 12h8"/><path d="M12 8v8"/></>);
export const CategorySocialIcon = createIcon(<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>);
export const CategorySpecialIcon = createIcon(<><path d="M12 2L3 7v10l9 5 9-5V7z"/><path d="M12 22V12"/><path d="M3 7l9-5 9 5"/></>);

// Chain Icons
export const ChainIcon = createIcon(<><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M17.66 17.66l1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M6.34 17.66l-1.41 1.41"/><path d="M19.07 4.93l-1.41 1.41"/><circle cx="12" cy="12" r="4"/></>);
export const LinkIcon = createIcon(<><path d="M10 13a5 5 0 0 0 7.54 .54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></>);

// Wallet / Currency
export const WalletIcon = createIcon(<><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4"/></>);
export const BankIcon = createIcon(<><rect x="2" y="3" width="20" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/><line x1="2" y1="9" x2="22" y2="9"/><line x1="2" y1="15" x2="22" y2="15"/></>);

// Animation state icons
export const PlayIcon = createIcon(<><polygon points="5 3 19 12 5 21 5 3"/></>);
export const PauseIcon = createIcon(<><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></>);
export const SkipNextIcon = createIcon(<><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></>);
export const SkipPrevIcon = createIcon(<><polygon points="19 4 9 12 19 20 19 4"/><line x1="5" y1="5" x2="5" y2="19"/></>);
export const RepeatIcon = createIcon(<><polyline points="4 17 10 11 4 5"/><polyline points="20 17 14 11 20 5"/><line x1="10" y1="11" x2="14" y2="11"/></>);
export const ShuffleIcon = createIcon(<><polyline points="16 3 21 3 21 8"/><polyline points="4 20 1.5 15.5 8 20"/><line x1="4" y1="11" x2="20" y2="11"/><line x1="4" y1="19" x2="20" y2="3"/></>);

// Status effects
export const LightningIcon = createIcon(<><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></>);
export const PoisonIcon = createIcon(<><path d="M12 2.5v19"/><path d="M18 8.5V5"/><path d="M6 8.5V5"/><path d="M17.2 13.5l-5.2 5.2"/><path d="M6.8 13.5l5.2 5.2"/></>);
export const BleedIcon = createIcon(<><path d="M12 2.5v19"/><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><circle cx="8" cy="16" r="3"/><circle cx="16" cy="16" r="3"/></>);
export const StunIcon = createIcon(<><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/><circle cx="12" cy="12" r="3"/></>);

// Camera / AR
export const CameraIcon = createIcon(<><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></>);
export const VideoIcon = createIcon(<><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></>);
export const MicIcon = createIcon(<><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="8" y1="22" x2="16" y2="22"/></>);

// Misc
export const EyeIcon = createIcon(<><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>);
export const EyeOffIcon = createIcon(<><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></>);
export const ExpandIcon = createIcon(<><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></>);
export const MinimizeIcon = createIcon(<><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="10" y1="14" x2="3" y2="21"/></>);
export const RotateCcwIcon = createIcon(<><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></>);
export const RotateCwIcon = createIcon(<><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></>);
export const MaximizeIcon = createIcon(<><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></>);

// Badge icons
export const BadgeIcon = createIcon(<><path d="M3.5 3.5c0-.65.5-1.5 1.5-1.5h13c.65 0 1.5 .5 1.5 1.5v13c0 .65-.5 1.5-1.5 1.5h-13c-.65 0-1.5-.5-1.5-1.5v-13z"/><path d="M12 12l-3 3 3 3 3-3-3-3z"/></>);
export const AwardIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/><path d="M8 14l4-4 4 4"/></>);

// Notification / Activity
export const ActivityIcon = createIcon(<><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></>);
export const BarChartIcon = createIcon(<><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></>);
export const PieChartIcon = createIcon(<><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2"/><line x1="12" y1="2" x2="12" y2="12"/><line x1="12" y1="12" x2="22" y2="12"/></>);

// Tier icons
export const TierBronzeIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/></>);
export const TierSilverIcon = createIcon(<><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/><path d="M12 22V12"/><path d="M22 15.5V8.5"/><path d="M2 15.5V8.5"/></>);
export const TierGoldIcon = createIcon(<><path d="M12 2L3 7v10l9 5 9-5V7z"/><path d="M12 22V12"/><path d="M3 7l9-5 9 5"/></>);
export const TierPlatinumIcon = createIcon(<><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>);
export const TierDiamondIcon = createIcon(<><path d="M12 2L3 7v10l9 5 9-5V7z"/><path d="M12 22V12"/><path d="M3 7l9-5 9 5"/><line x1="12" y1="2" x2="12" y2="22"/><line x1="3" y1="7" x2="21" y2="7"/></>);
export const TierMythicIcon = createIcon(<><circle cx="12" cy="12" r="10"/><path d="M12 2v20"/><path d="M2 12h20"/><path d="M4.93 4.93l14.14 14.14"/><path d="M19.07 4.93l-14.14 14.14"/><circle cx="12" cy="12" r="4"/></>);

// Utility functions
export function getRarityIcon(rarity: string) {
  switch (rarity?.toLowerCase()) {
    case 'oddiy':
    case 'common':
      return CommonIcon;
    case 'noyob':
    case 'rare':
      return RareIcon;
    case 'epik':
    case 'epic':
      return EpicIcon;
    case 'afsonaviy':
    case 'legendary':
      return LegendaryIcon;
    case 'mythic':
      return MythicIcon;
    case 'limited':
      return BadgeIcon;
    default:
      return CommonIcon;
  }
}

export function getRarityColor(rarity: string) {
  switch (rarity?.toLowerCase()) {
    case 'oddiy':
    case 'common':
      return '#9ca3af';
    case 'noyob':
    case 'rare':
      return '#3b82f6';
    case 'epik':
    case 'epic':
      return '#a855f7';
    case 'afsonaviy':
    case 'legendary':
      return '#f59e0b';
    case 'mythic':
      return '#ec4899';
    case 'limited':
      return '#ef4444';
    default:
      return '#9ca3af';
  }
}

export function getDifficultyIcon(difficulty: string) {
  switch (difficulty?.toLowerCase()) {
    case 'easy':
      return DifficultyEasyIcon;
    case 'medium':
      return DifficultyMediumIcon;
    case 'hard':
      return DifficultyHardIcon;
    case 'extreme':
      return DifficultyExtremeIcon;
    case 'legendary':
      return DifficultyLegendaryIcon;
    default:
      return DifficultyEasyIcon;
  }
}

export function getDifficultyLabel(difficulty: string): string {
  switch (difficulty?.toLowerCase()) {
    case 'easy':
      return 'Easy';
    case 'medium':
      return 'Medium';
    case 'hard':
      return 'Hard';
    case 'extreme':
      return 'Extreme';
    case 'legendary':
      return 'Legendary';
    default:
      return difficulty ?? 'Unknown';
  }
}

export function getDifficultyColor(difficulty: string) {
  switch (difficulty?.toLowerCase()) {
    case 'easy':
      return '#22c55e';
    case 'medium':
      return '#3b82f6';
    case 'hard':
      return '#f59e0b';
    case 'extreme':
      return '#ef4444';
    case 'legendary':
      return '#ec4899';
    default:
      return '#6b7280';
  }
}

export function getCategoryIcon(category: string) {
  switch (category?.toLowerCase()) {
    case 'pushups':
      return CategoryPushupsIcon;
    case 'bosses':
      return CategoryBossesIcon;
    case 'streak':
      return CategoryStreakIcon;
    case 'duel':
      return CategoryDuelIcon;
    case 'social':
      return CategorySocialIcon;
    case 'special':
      return CategorySpecialIcon;
    default:
      return CategoryPushupsIcon;
  }
}

export function getTierIcon(tier: string) {
  switch (tier?.toLowerCase()) {
    case 'bronze':
      return TierBronzeIcon;
    case 'silver':
      return TierSilverIcon;
    case 'gold':
      return TierGoldIcon;
    case 'platinum':
      return TierPlatinumIcon;
    case 'diamond':
      return TierDiamondIcon;
    case 'mythic':
      return TierMythicIcon;
    default:
      return TierBronzeIcon;
  }
}

export function getTierColor(tier: string) {
  switch (tier?.toLowerCase()) {
    case 'bronze':
      return '#cd7f32';
    case 'silver':
      return '#c0c0c0';
    case 'gold':
      return '#fbbf24';
    case 'platinum':
      return '#e5e4e2';
    case 'diamond':
      return '#60a5fa';
    case 'mythic':
      return '#ec4899';
    default:
      return '#cd7f32';
  }
}