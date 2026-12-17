import { useEffect } from 'react';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Inbox, Loader2, X, AlertTriangle } from 'lucide-react';
import { MONTHS, STATUS } from '../utils/format';

/* ---------- Buttons ---------- */
const VARIANTS = {
  primary: 'bg-navy-900 text-white hover:bg-navy-800 shadow-[0_8px_20px_-8px_rgba(11,42,91,.6)]',
  brand: 'bg-brand text-white hover:bg-brand-600 shadow-[0_8px_20px_-8px_rgba(30,136,229,.6)]',
  outline: 'border border-line bg-white text-navy-900 hover:border-brand hover:text-brand',
  ghost: 'text-ink-soft hover:bg-brand-50 hover:text-navy-900',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  white: 'bg-white text-navy-900 hover:bg-brand-50',
};

export function Button({ variant = 'primary', size = 'md', loading, arrow, icon: Icon, className = '', children, ...props }) {
  const sizes = { sm: 'h-8 px-3.5 text-xs', md: 'h-10 px-5 text-sm', lg: 'h-12 px-6 text-sm' };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${sizes[size]} ${className}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
      {arrow && !loading && <ArrowRight className="h-4 w-4" />}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className = '', ...props }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={`grid h-8 w-8 place-items-center rounded-full border border-line bg-white text-ink-soft transition hover:border-brand hover:text-brand disabled:opacity-40 ${className}`}
      {...props}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

/* ---------- Layout bits ---------- */
export function PageHeader({ eyebrow, title, highlight, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1 className="mt-1.5 text-2xl sm:text-[28px]">
          {title} {highlight && <span className="text-gradient">{highlight}</span>}
        </h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-ink-soft">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, subtitle, action, className = '', bodyClass = 'p-5', children }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            {title && <h3 className="text-[15px]">{title}</h3>}
            {subtitle && <p className="text-xs text-ink-mute">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function StatCard({ icon: Icon, label, value, hint, tone = 'brand' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand ring-brand-100',
    green: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    red: 'bg-red-50 text-red-600 ring-red-100',
    amber: 'bg-amber-50 text-amber-600 ring-amber-100',
    navy: 'bg-navy-900 text-white ring-navy-900',
    violet: 'bg-violet-50 text-violet-600 ring-violet-100',
  };
  return (
    <div className="card group relative overflow-hidden p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
      <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br from-brand-50 to-transparent" />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink-mute">{label}</p>
          <p className="mt-2 text-2xl font-bold text-navy-900">{value}</p>
          {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
        </div>
        {Icon && (
          <span className={`grid h-11 w-11 place-items-center rounded-full ring-1 ${tones[tone]}`}>
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>
    </div>
  );
}

export function StatusBadge({ status }) {
  const s = STATUS[status];
  if (!s) return <span className="text-ink-mute">—</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${s.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function Badge({ children, tone = 'slate' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    blue: 'bg-brand-50 text-brand-600',
    green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-700',
    navy: 'bg-navy-900 text-white',
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

/* ---------- Form ---------- */
export function Field({ label, error, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="label">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-[11px] text-ink-mute">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] text-red-600">{error}</span>}
    </label>
  );
}

export const Input = (props) => <input className="input" {...props} />;

export function Select({ children, className = '', ...props }) {
  return (
    <div className={`relative ${className}`}>
      <select className="input appearance-none pr-9" {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
    </div>
  );
}

export function MonthYearPicker({ value, onChange, className = '' }) {
  const [y, m] = value.split('-').map(Number);
  const now = new Date().getFullYear();
  const years = [];
  for (let i = now + 1; i >= now - 8; i -= 1) years.push(i);
  const shift = (d) => {
    const dt = new Date(Date.UTC(y, m - 1 + d, 1));
    onChange(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  };
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <IconButton icon={ChevronLeft} label="Previous month" onClick={() => shift(-1)} type="button" />
      <Select aria-label="Month" value={m} onChange={(e) => onChange(`${y}-${String(e.target.value).padStart(2, '0')}`)} className="!w-36">
        {MONTHS.map((name, i) => (
          <option key={name} value={i + 1}>
            {name}
          </option>
        ))}
      </Select>
      <Select aria-label="Year" value={y} onChange={(e) => onChange(`${e.target.value}-${String(m).padStart(2, '0')}`)} className="!w-24">
        {years.map((yr) => (
          <option key={yr}>{yr}</option>
        ))}
      </Select>
      <IconButton icon={ChevronRight} label="Next month" onClick={() => shift(1)} type="button" />
    </div>
  );
}

/* ---------- Feedback ---------- */
export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-14 text-sm text-ink-mute">
      <Loader2 className="h-5 w-5 animate-spin text-brand" /> {label}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="chip-icon mb-3 h-14 w-14">
        <Icon className="h-6 w-6" />
      </span>
      <p className="font-semibold text-navy-900">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-mute">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4" /> {message}
      </span>
      {onRetry && (
        <button className="font-semibold underline" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[92vh] w-full ${widths[size]} flex-col rounded-t-2xl bg-white shadow-lift sm:rounded-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h3 className="text-base">{title}</h3>
            {subtitle && <p className="text-xs text-ink-mute">{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

/* ---------- Table ---------- */
export function Table({ columns, rows, rowKey = (r) => r._id, onRowClick, empty }) {
  if (!rows?.length) return empty || <EmptyState />;
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="min-w-full divide-y divide-line">
        <thead className="bg-brand-50/60">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`th ${c.align === 'right' ? 'text-right' : ''} ${c.className || ''}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line bg-white">
          {rows.map((r, i) => (
            <tr key={rowKey(r, i)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'cursor-pointer transition hover:bg-brand-50/50' : 'hover:bg-slate-50/60'}>
              {columns.map((c) => (
                <td key={c.key} className={`td ${c.align === 'right' ? 'text-right tabular-nums' : ''} ${c.className || ''}`}>
                  {c.render ? c.render(r, i) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, pages, total, onPage }) {
  if (!pages || pages <= 1) return total ? <p className="px-5 py-3 text-xs text-ink-mute">{total} record(s)</p> : null;
  return (
    <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-ink-mute">
      <span>
        Page {page} of {pages} · {total} record(s)
      </span>
      <div className="flex gap-2">
        <IconButton icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} />
        <IconButton icon={ChevronRight} label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} />
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger, loading, onConfirm, onClose, children }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-soft">{message}</p>
      {children}
    </Modal>
  );
}
