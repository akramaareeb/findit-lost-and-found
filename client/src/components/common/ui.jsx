import { AlertCircle, Inbox, Loader2, X } from 'lucide-react';
import { imageUrl } from '../../services/api';

export function Spinner({ label = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-stone-600">
      <Loader2 className="animate-spin" />
      {label}
    </div>
  );
}
export function EmptyState({ title, message }) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 bg-cream px-6 py-14 text-center">
      <Inbox className="mx-auto text-stone-400" size={40} />
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <p className="mt-1 text-stone-600">{message}</p>
    </div>
  );
}
export function ErrorState({ message, onRetry }) {
  return (
    <div className="rounded-3xl border border-red-200 bg-red-50 px-6 py-10 text-center text-red-800">
      <AlertCircle className="mx-auto" size={36} />
      <p className="mt-3 font-medium">{message}</p>
      {onRetry && (
        <button className="btn-secondary mt-4" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function PageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-stone-600">{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  onCancel,
  onConfirm,
  busy,
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-3xl bg-cream p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button aria-label="Close" onClick={onCancel}>
            <X />
          </button>
        </div>
        <p className="mt-3 text-stone-600">{message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn-danger" disabled={busy} onClick={onConfirm}>
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
export function FieldError({ error }) {
  return error ? <p className="mt-1 text-sm text-red-600">{error.message}</p> : null;
}

export function Avatar({ user, size = 'h-10 w-10 text-sm' }) {
  if (user?.profileImage?.url) {
    return (
      <img
        src={imageUrl(user.profileImage.url)}
        alt={user.name || 'Profile'}
        className={`${size} shrink-0 rounded-full object-cover ring-2 ring-amber-300`}
      />
    );
  }
  const letters = (user?.name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');
  return (
    <span
      className={`${size} inline-flex shrink-0 items-center justify-center rounded-full bg-brand-700 font-bold text-white ring-2 ring-amber-300`}
      aria-label={user?.name || 'Profile'}
    >
      {letters}
    </span>
  );
}
