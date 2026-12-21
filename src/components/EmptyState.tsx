import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  sub?: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, sub, action }: EmptyStateProps) {
  return (
    <div className="py-12 px-6 flex flex-col items-center justify-center text-center">
      <div className="w-12 h-12 rounded-lg bg-[#171A22] border border-white/[0.08] flex items-center justify-center text-[#9398A6] mb-4">
        {icon ?? <Inbox className="w-5 h-5" />}
      </div>
      <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">{title}</div>
      {sub && <p className="text-sm text-[#9398A6] mt-1.5 max-w-sm">{sub}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
