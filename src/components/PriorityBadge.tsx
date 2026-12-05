import { AlertTriangle, CheckCircle2, HelpCircle, Info } from 'lucide-react';
import type { PriorityLevel } from '../types/analysis';
import { PRIORITY_LABELS } from '../lib/labels';

interface PriorityBadgeProps {
  priority: PriorityLevel;
  prefix?: string;
}

export function PriorityBadge({ priority, prefix }: PriorityBadgeProps) {
  const styles: Record<PriorityLevel, { text: string; border: string; bg: string; Icon: typeof Info }> = {
    urgent: {
      text: 'text-red-800',
      border: 'border-red-300',
      bg: 'bg-red-50',
      Icon: AlertTriangle,
    },
    high: {
      text: 'text-amber-900',
      border: 'border-amber-300',
      bg: 'bg-amber-50',
      Icon: AlertTriangle,
    },
    moderate: {
      text: 'text-blue-900',
      border: 'border-blue-200',
      bg: 'bg-blue-50',
      Icon: Info,
    },
    low: {
      text: 'text-emerald-900',
      border: 'border-emerald-200',
      bg: 'bg-emerald-50',
      Icon: CheckCircle2,
    },
    unknown: {
      text: 'text-slate-700',
      border: 'border-slate-300',
      bg: 'bg-slate-100',
      Icon: HelpCircle,
    },
  };

  const config = styles[priority] ?? styles.unknown;
  const Icon = config.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border ${config.bg} ${config.border} ${config.text} whitespace-nowrap`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{prefix ? `${prefix}: ` : ''}{PRIORITY_LABELS[priority]}</span>
    </span>
  );
}
