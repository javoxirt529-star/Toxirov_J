interface Props {
  size?: number;
}

export function BrandCrest({ size = 34 }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className="shrink-0" aria-hidden="true">
      <path d="M20 2L36 10V24C36 31.2 29.1 35.9 20 38.5C10.9 35.9 4 31.2 4 24V10L20 2Z" fill="#171A22" stroke="#FF5C1A" strokeWidth="1.8" />
      <path d="M13 27V13H22.2C25.6 13 27.6 14.8 27.6 17.8C27.6 20.8 25.6 22.6 22.2 22.6H17.4V27H13ZM17.4 19.2H21.7C22.8 19.2 23.4 18.7 23.4 17.8C23.4 16.9 22.8 16.4 21.7 16.4H17.4V19.2Z" fill="#F5F2EB" />
      <path d="M22.5 29L27.5 24.5" stroke="#FF5C1A" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
