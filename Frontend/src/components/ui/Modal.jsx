import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2 } from 'lucide-react';
import { useFocusTrap, useScrollLock } from '../../hooks/useOverlay';

const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
};

/**
 * The one modal shell for the whole app (Chunk 6). Every dialog gets the
 * same behaviour: role="dialog", aria-modal, aria-labelledby pointing at
 * the heading, Escape and backdrop dismissal, a focus trap with focus
 * return to the opener, a labelled 44px close button, body scroll lock,
 * and a max-height with internal scroll so short screens never clip it.
 *
 * Put `data-autofocus` on the element that should receive focus first
 * (the safe choice in a confirmation, Close in a detail view); otherwise
 * focus lands on the dialog itself and Tab moves to the first control.
 */
export default function Modal({
  open = true,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeLabel = 'Close dialog',
  hideCloseButton = false,
  closeDisabled = false,
  role = 'dialog',
  bodyClassName = '',
  zClassName = 'z-50',
}) {
  const dialogRef = useRef(null);
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `modal-title-${reactId}`;
  const descriptionId = description ? `modal-description-${reactId}` : undefined;

  const requestClose = () => {
    if (!closeDisabled) onClose?.();
  };

  useScrollLock(open);
  useFocusTrap(dialogRef, open, { onEscape: requestClose });

  if (!open) return null;

  return createPortal(
    <div
      className={`fixed inset-0 ${zClassName} flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs`}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className={`flex max-h-[calc(100dvh-2rem)] w-full ${SIZE_CLASSES[size] || SIZE_CLASSES.md} flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none animate-fade-in duration-150`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-base font-bold break-words text-slate-900"
            >
              {title}
            </h2>
            {description && (
              <p
                id={descriptionId}
                className="mt-0.5 text-sm break-words text-slate-500"
              >
                {description}
              </p>
            )}
          </div>
          {!hideCloseButton && (
            <button
              type="button"
              onClick={requestClose}
              disabled={closeDisabled}
              aria-label={closeLabel}
              className="-mt-2 -mr-2 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {children && (
          <div className={`overflow-y-auto px-5 py-4 ${bodyClassName}`}>
            {children}
          </div>
        )}

        {footer && (
          <div className="shrink-0 border-t border-slate-100 px-5 py-4">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

/**
 * The one destructive-confirmation pattern: it names the record being
 * acted on, focuses Cancel first, and cannot be dismissed mid-action.
 */
export function ConfirmDialog({
  open = true,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = true,
  busy = false,
  busyLabel,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      role="alertdialog"
      closeDisabled={busy}
      footer={
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            disabled={busy}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${
              destructive
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {busy && busyLabel ? busyLabel : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="text-sm leading-relaxed break-words text-slate-600">
        {message}
      </div>
    </Modal>
  );
}
