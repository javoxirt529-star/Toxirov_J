import { useId } from 'react';

interface Props {
  size?: number;
  className?: string;
}

/** Forged YADRO crystal currency emblem */
export function CurrencyIcon({ size = 20, className = '' }: Props) {
  const gradId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="48%" stopColor="#FF7A2F" />
          <stop offset="100%" stopColor="#C2410C" />
        </linearGradient>
      </defs>
      <path
        d="M12 1.8L20.2 9L12 22.2L3.8 9L12 1.8Z"
        fill={`url(#${gradId})`}
        stroke="#09090B"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M12 1.8L12 22.2M3.8 9L20.2 9M12 1.8L7.9 9L12 22.2M12 1.8L16.1 9L12 22.2"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}
