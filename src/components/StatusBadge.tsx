import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { ApplicationStatus } from '../types';

interface StatusBadgeProps {
  status: ApplicationStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  if (status === 'Accepted') {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm whitespace-nowrap shrink-0"
      >
        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
        <span>Accepted</span>
      </span>
    );
  }

  if (status === 'Rejected') {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-sm whitespace-nowrap shrink-0"
      >
        <XCircle className="w-4 h-4" aria-hidden="true" />
        <span>Rejected</span>
      </span>
    );
  }

  return (
    <span
      role="status"
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap shrink-0"
    >
      <Clock className="w-4 h-4" aria-hidden="true" />
      <span>Pending</span>
    </span>
  );
}
