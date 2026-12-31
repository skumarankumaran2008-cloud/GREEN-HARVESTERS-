import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { AlertState } from '../types';

interface AlertBannerProps {
  alert: AlertState | null;
  onDismiss: () => void;
}

export function AlertBanner({ alert, onDismiss }: AlertBannerProps) {
  if (!alert) return null;

  const isError = alert.type === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-center justify-between gap-3 p-4 rounded-md border mb-6 ${
        isError
          ? 'bg-error-container text-on-error-container border-error/30'
          : 'bg-success-container text-on-success-container border-success/30'
      }`}
    >
      <div className="flex items-center gap-3">
        {isError ? (
          <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
        )}
        <span className="font-body text-body-md font-bold">{alert.message}</span>
      </div>
      <button
        type="button"
        aria-label="Dismiss alert"
        onClick={onDismiss}
        className="p-1 rounded-full hover:bg-on-surface/10 transition-colors cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
