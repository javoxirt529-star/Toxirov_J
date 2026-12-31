import { useState } from 'react';
import { Award, Check, Lock, X } from 'lucide-react';
import {
  CORE_AVATARS,
  PRO_AVATARS,
  getAvatarById,
  isAvatarUnlocked,
  type AvatarDef
} from '../lib/avatars';
import { AvatarCircle } from './AvatarCircle';
import { useT } from '../i18n';

interface Props {
  open: boolean;
  currentAvatarId?: string | null;
  level: number;
  isVip?: boolean;
  onClose: () => void;
  onSelect: (avatarId: string) => Promise<void> | void;
}

export function AvatarPickerModal({
  open,
  currentAvatarId,
  level,
  isVip = false,
  onClose,
  onSelect
}: Props) {
  const { t } = useT();
  const [picked, setPicked] = useState<string>(getAvatarById(currentAvatarId).id);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const pickedAvatar = getAvatarById(picked);
  const pickedUnlocked = isAvatarUnlocked(pickedAvatar, level, isVip);

  async function handleConfirm() {
    if (!pickedUnlocked || saving) return;
    setSaving(true);
    try {
      await onSelect(pickedAvatar.id);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  function renderGrid(list: AvatarDef[]) {
    return (
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-x-2.5 sm:gap-x-3 gap-y-5">
        {list.map((av) => {
          const unlocked = isAvatarUnlocked(av, level, isVip);
          const isSelected = picked === av.id;
          return (
            <button
              key={av.id}
              type="button"
              onClick={() => setPicked(av.id)}
              className="group flex flex-col items-center gap-2 focus:outline-none cursor-pointer"
            >
              <AvatarCircle
                avatar={av}
                size="fluid"
                selected={isSelected}
                locked={!unlocked}
                unlockLevel={av.unlockLevel}
                className="max-w-[78px] transition-transform duration-150 group-hover:scale-105"
              />
              <div className="flex flex-col items-center leading-tight min-w-0 w-full">
                <span
                  className={`text-xs font-semibold text-center leading-tight break-words max-w-full ${
                    isSelected
                      ? 'text-[#FDE047]'
                      : unlocked
                      ? 'text-[#E5E7EB]'
                      : 'text-[#9398A6]'
                  }`}
                >
                  {av.name}
                </span>
                {!unlocked && (
                  <span className="text-[10px] font-mono text-[#EAB308]/85 mt-0.5">
                    LVL {av.unlockLevel}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-3xl bg-[#0F1322] border border-white/[0.1] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4 border-b border-white/[0.06] shrink-0">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[#F5F2EB] leading-none">
              {t('avatar.title')}
            </h2>
            <p className="text-xs sm:text-sm text-[#9CA3AF] mt-2 leading-snug">
              {t('avatar.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.1] flex items-center justify-center text-[#C4C8D4] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Avatar Grid */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {renderGrid(CORE_AVATARS)}

          {/* Legends Pro Section Divider (mirrors reference) */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center gap-2 text-[#FDE047] font-display text-2xl font-bold tracking-wide shrink-0">
                <Award className="w-5 h-5" />
                <span>{t('avatar.proSection')}</span>
              </div>
              <div className="flex-1 h-px bg-white/[0.12]" />
            </div>

            {renderGrid(PRO_AVATARS)}
          </div>
        </div>

        {/* Footer Confirm Bar */}
        <div className="px-6 py-4 bg-[#0B0E1A] border-t border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarCircle avatar={pickedAvatar} size="md" selected={pickedUnlocked} locked={!pickedUnlocked} />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#F5F2EB] truncate">{pickedAvatar.name}</div>
              <div className="text-[11px] font-mono text-[#9398A6] truncate">
                {pickedUnlocked
                  ? t('avatar.unlocked')
                  : `${t('avatar.unlockAt')} LVL ${pickedAvatar.unlockLevel}`}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!pickedUnlocked || saving}
            onClick={handleConfirm}
            className={`shrink-0 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-extrabold uppercase tracking-wide transition-all cursor-pointer ${
              pickedUnlocked
                ? 'bg-[#EAB308] hover:bg-[#FACC15] text-[#09090B]'
                : 'bg-white/[0.08] text-[#9398A6] cursor-not-allowed'
            }`}
          >
            {pickedUnlocked ? (
              <>
                <Check className="w-4 h-4" />
                {saving ? '...' : t('avatar.save')}
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                LVL {pickedAvatar.unlockLevel}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
