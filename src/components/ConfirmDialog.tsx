import { useEffect } from 'react';
import { Trash2 } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Yes, Delete',
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/55"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-body"
        className="rounded-md bg-surface-container-lowest border border-outline-variant p-6 max-w-md w-full shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center gap-3 mb-3">
          <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-error-container text-error shrink-0">
            <Trash2 className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 id="confirm-dialog-title" className="font-title text-title-lg text-on-surface">
            {title}
          </h2>
        </header>
        <div id="confirm-dialog-body" className="mb-6">
          <p className="font-body text-body-md text-on-surface-variant">{description}</p>
        </div>
        <footer className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 rounded-[10px] bg-surface-container-low text-on-surface border border-outline-variant font-label text-label-lg hover:bg-surface-container transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-5 py-2.5 rounded-[10px] bg-error text-on-error font-label text-label-lg hover:opacity-90 transition-opacity cursor-pointer"
          >
            {confirmLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}
