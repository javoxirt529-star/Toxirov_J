import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { isOnline, onConnectivityChange } from '../lib/offline';

export function OfflineBanner() {
  const [online, setOnline] = useState(isOnline());
  useEffect(() => {
    return onConnectivityChange(setOnline);
  }, []);
  if (online) return null;
  return (
    <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#1D160E] border border-[#EAB308]/35 text-[#FDE68A] text-xs font-medium flex items-center gap-2.5">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Oflayn rejim — push-uplar navbatga saqlanadi va internet qaytganda sinxronlanadi.</span>
    </div>
  );
}
