import { useState } from 'react';
import { Lock } from 'lucide-react';
import { getAvatarById, type AvatarDef } from '../lib/avatars';
import { getUnlockedStreakFrame } from '../lib/viralFeatures';

interface Props {
  avatarId?: string | null;
  avatar?: AvatarDef;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'fluid';
  selected?: boolean;
  locked?: boolean;
  unlockLevel?: number;
  streakDays?: number;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<Props['size']>, string> = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
  xl: 'w-20 h-20',
  fluid: 'w-full aspect-square'
};

export function AvatarCircle({
  avatarId,
  avatar: avatarProp,
  size = 'md',
  selected = false,
  locked = false,
  unlockLevel,
  streakDays,
  className = ''
}: Props) {
  const [broken, setBroken] = useState(false);
  const avatar = avatarProp ?? getAvatarById(avatarId);
  const streakFrame = !locked && typeof streakDays === 'number' ? getUnlockedStreakFrame(streakDays) : null;

  return (
    <div className={`relative shrink-0 ${SIZE_CLASSES[size]} ${className}`}>
      <div
        className={`relative w-full h-full rounded-full overflow-hidden flex items-center justify-center transition-all ${
          streakFrame
            ? 'ring-[3px] ring-offset-2 ring-offset-[#0D0E12]'
            : selected
            ? 'ring-[3px] ring-[#EAB308] ring-offset-2 ring-offset-[#0D0E12] shadow-[0_0_20px_rgba(234,179,8,0.45)]'
            : locked
            ? 'ring-1 ring-white/15'
            : 'ring-2 ring-white/12'
        }`}
        style={{
          background: `radial-gradient(circle at 35% 25%, ${avatar.accent}55, #0B0D14 78%)`,
          ...(streakFrame
            ? {
                boxShadow: `0 0 20px ${streakFrame.glowColor}, 0 0 0 3px ${streakFrame.ringColor}`
              }
            : {})
        }}
      >
        {!broken ? (
          <img
            src={avatar.src}
            alt={avatar.name}
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
            style={avatar.filter ? { filter: avatar.filter } : undefined}
            className={`w-full h-full object-cover object-top transition-all ${
              locked ? 'brightness-[0.55] saturate-75' : ''
            }`}
          />
        ) : (
          <span
            className="font-display font-extrabold uppercase text-[#F5F2EB] select-none"
            style={{ fontSize: size === 'xs' ? 12 : size === 'sm' ? 15 : size === 'md' ? 20 : 28 }}
          >
            {avatar.name.slice(0, 1)}
          </span>
        )}

        {locked && (
          <div className="absolute inset-0 bg-black/25 pointer-events-none" />
        )}
      </div>

      {locked && (
        <span
          className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#EAB308] border-2 border-[#0D0E12] flex items-center justify-center shadow-lg"
          title={unlockLevel ? `LVL ${unlockLevel}` : undefined}
        >
          <Lock className="w-3 h-3 text-[#09090B]" strokeWidth={2.75} />
        </span>
      )}
    </div>
  );
}
