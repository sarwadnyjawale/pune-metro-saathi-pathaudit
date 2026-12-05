import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, Info } from 'lucide-react';

interface StatusNoticeProps {
  tone?: 'info' | 'warning' | 'danger';
  title: string;
  children: ReactNode;
}

export function StatusNotice({ tone = 'info', title, children }: StatusNoticeProps) {
  const toneStyles = {
    info: {
      box: 'bg-white border-slate-200 text-slate-800',
      title: 'text-slate-900',
      Icon: Info,
      iconColor: 'text-blue-700',
    },
    warning: {
      box: 'bg-amber-50/70 border-amber-300 text-amber-950',
      title: 'text-amber-950',
      Icon: AlertTriangle,
      iconColor: 'text-amber-700',
    },
    danger: {
      box: 'bg-red-50 border-red-300 text-red-950',
      title: 'text-red-950',
      Icon: AlertCircle,
      iconColor: 'text-red-700',
    },
  }[tone];

  const Icon = toneStyles.Icon;

  return (
    <div className={`rounded-xl border p-4 ${toneStyles.box}`}>
      <div className="flex items-start gap-3">
        <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${toneStyles.iconColor}`} aria-hidden="true" />
        <div className="space-y-1 text-sm leading-relaxed">
          <p className={`font-semibold ${toneStyles.title}`}>{title}</p>
          <div>{children}</div>
        </div>
      </div>
    </div>
  );
}
