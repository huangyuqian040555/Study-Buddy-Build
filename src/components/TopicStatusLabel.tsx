import { AlertTriangle, CheckCircle2, CircleDashed, Clock } from 'lucide-react';
import type { TopicStatus } from '../types/study';

interface TopicStatusLabelProps {
  status: TopicStatus;
  className?: string;
}

export function TopicStatusLabel({ status, className = '' }: TopicStatusLabelProps) {
  switch (status) {
    case 'stronger':
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap ${className}`}>
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Stronger Topic</span>
        </span>
      );
    case 'weaker':
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap ${className}`}>
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Weaker · Priority</span>
        </span>
      );
    case 'reported-improvement':
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 whitespace-nowrap ${className}`}>
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Reported · Not Yet Verified</span>
        </span>
      );
    case 'unassessed':
    default:
      return (
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap ${className}`}>
          <CircleDashed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Unassessed</span>
        </span>
      );
  }
}
