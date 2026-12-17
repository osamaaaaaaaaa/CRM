import { createPortal } from 'react-dom';
import { ar } from '../../i18n/ar';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = ar.common.delete,
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  // On the body, because the page wrapper's entrance animation is a transform, which
  // would otherwise pin this overlay to the page content instead of the screen.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="animate-popover-in w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
        <div className="space-y-1.5">
          <h2 id="confirm-dialog-title" className="text-sm font-semibold text-slate-900 text-start">
            {title}
          </h2>
          <p className="text-xs leading-relaxed text-slate-500 text-start">{message}</p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3.5">
          <Button variant="secondary" size="sm" onClick={onCancel} disabled={isPending}>
            {ar.common.cancel}
          </Button>
          <Button variant="danger" size="sm" onClick={onConfirm} disabled={isPending}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
