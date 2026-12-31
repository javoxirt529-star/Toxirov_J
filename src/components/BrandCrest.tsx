interface Props {
  size?: number;
}

export function BrandCrest({ size = 34 }: Props) {
  return (
    <img
      src="/pwa-192x192.png"
      width={size}
      height={size}
      alt="Pushup Legends"
      className="shrink-0 rounded-lg object-cover select-none"
      draggable={false}
    />
  );
}
