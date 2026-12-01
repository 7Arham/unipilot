import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 right-4 z-50 flex max-w-sm flex-col gap-2 md:bottom-5"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-sm transition-all ${
            t.type === 'error'
              ? 'border-red-200 bg-white text-[#B91C1C] dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400'
              : t.type === 'success'
                ? 'border-emerald-200 bg-white text-[#13835B] dark:border-emerald-900/60 dark:bg-slate-900 dark:text-emerald-400'
                : 'border-slate-200 bg-white text-[#172033] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
          }`}
        >
          {t.type === 'error' && <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          {t.type === 'success' && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
          {t.type === 'info' && <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#6155F5]" />}
          <span className="flex-1 text-slate-800 dark:text-slate-100">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#6155F5] dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

/**
 * Accessible status indicator: always pairs color with an icon and explicit text label.
 * Avoids pill badges per design constitution.
 */
export function StatusLabel({
  tone,
  label,
}: {
  tone: 'safe' | 'warning' | 'danger' | 'neutral';
  label: string;
}) {
  const styles = {
    safe: 'text-[#13835B] dark:text-emerald-400',
    warning: 'text-[#B45309] dark:text-amber-400',
    danger: 'text-[#B91C1C] dark:text-red-400',
    neutral: 'text-[#64748B] dark:text-slate-400',
  }[tone];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${styles}`}>
      {tone === 'safe' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {tone === 'warning' && <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {tone === 'danger' && <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {tone === 'neutral' && <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-sm text-[#B91C1C] dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
    >
      <div className="flex items-center gap-2">
        <XCircle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-[#6155F5] dark:border-red-800 dark:bg-slate-900 dark:text-red-300 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
      <h3 className="text-base font-semibold text-[#172033] dark:text-slate-100">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#64748B] dark:text-slate-400">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-lg bg-[#6155F5] px-4 py-2 text-sm font-medium text-white hover:bg-[#5044E5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6155F5] whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ModalDialog({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900`}
      >
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-200 pb-3 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-[#172033] dark:text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#6155F5] dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <ModalDialog open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm text-[#64748B] dark:text-slate-300">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#172033] hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50 whitespace-nowrap shrink-0 ${
            destructive
              ? 'bg-[#B91C1C] hover:bg-red-800'
              : 'bg-[#6155F5] hover:bg-[#5044E5]'
          }`}
        >
          {loading ? 'Working...' : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
