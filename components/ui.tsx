"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import {
  AlertIcon,
  CheckCircleIcon,
  CloseIcon,
  CopyIcon,
  InfoIcon,
  SearchIcon,
} from "@/components/Icons";
import { cn } from "@/lib/format";

/* ——— Page header ——— */

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1 className="page-title">{title}</h1>
        {description ? <p className="page-copy">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2">{action}</div> : null}
    </header>
  );
}

/* ——— Panels / banners ——— */

export function Panel({
  children,
  className,
  hover = false,
}: {
  children: ReactNode;
  className?: string;
  hover?: boolean;
}) {
  return (
    <section
      className={cn("glass panel-pad", hover && "glass-card", className)}
    >
      {children}
    </section>
  );
}

export function SectionTitle({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel-head mb-4">
      <div>
        <h2 className="panel-title">{title}</h2>
        {hint ? (
          <p className="mt-1 text-[0.72rem] leading-relaxed text-[#809285]">
            {hint}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function Banner({
  tone = "info",
  children,
  icon = true,
}: {
  tone?: "error" | "ok" | "info";
  children: ReactNode;
  icon?: boolean;
}) {
  const toneClass = {
    error: "banner-error",
    ok: "banner-success",
    info: "banner-info",
  }[tone];

  const Glyph =
    tone === "error" ? AlertIcon : tone === "ok" ? CheckCircleIcon : InfoIcon;

  return (
    <div className={cn("banner", toneClass)} role={tone === "error" ? "alert" : undefined}>
      {icon ? <Glyph size={16} /> : null}
      <div>{children}</div>
    </div>
  );
}

/* ——— Avatars / badges ——— */

export function Avatar({
  name,
  size = "md",
  round = false,
}: {
  name: string;
  size?: "md" | "lg";
  round?: boolean;
}) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length
    ? `${parts[0][0]}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase()
    : "?";

  return (
    <span
      className={cn(
        "avatar",
        size === "lg" && "avatar-lg",
        round && "avatar-round",
      )}
      aria-hidden="true"
    >
      {letters}
    </span>
  );
}

export function StatusBadge({ status }: { status?: string }) {
  const normalized = (status ?? "").toLowerCase();
  const tone =
    normalized === "confirmed"
      ? "badge-neon"
      : normalized === "waitlisted"
        ? "badge-amber"
        : normalized === "cancelled"
          ? "badge-danger"
          : "badge-muted";

  return (
    <span className={cn("badge", tone)}>
      {normalized === "confirmed" ? (
        <CheckCircleIcon size={10} />
      ) : normalized === "cancelled" ? (
        <AlertIcon size={10} />
      ) : null}
      {normalized || "unknown"}
    </span>
  );
}

export function ArrivalBadge({ time }: { time?: string | null }) {
  return time ? (
    <span className="badge badge-mint">
      <CheckCircleIcon size={10} />
      checked in
    </span>
  ) : (
    <span className="badge badge-muted">awaiting scan</span>
  );
}

/* ——— Form controls ——— */

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {hint ? <span className="field-hint">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

export function TextInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn("input", className)} />;
}

export function TextArea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn("textarea", className)} />;
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn("select", className)}>
      {children}
    </select>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("search-wrap", className)}>
      <SearchIcon size={15} />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="input"
        aria-label={placeholder}
      />
    </div>
  );
}

/* ——— Buttons ——— */

type ButtonTone = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  children,
  tone = "primary",
  size = "md",
  loading = false,
  className,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ButtonTone;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "btn",
        `btn-${tone}`,
        size === "sm" && "btn-sm",
        size === "lg" && "btn-lg",
        className,
      )}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  tone = "default",
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  tone?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      {...props}
      aria-label={label}
      title={label}
      className={cn("icon-btn", tone === "danger" && "danger", className)}
    >
      {children}
    </button>
  );
}

/* ——— Animated number ——— */

export function AnimatedNumber({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const reducedFrame = requestAnimationFrame(() => setDisplay(value));
      return () => cancelAnimationFrame(reducedFrame);
    }

    let frame = 0;
    const start = performance.now();
    const from = 0;
    const duration = 850;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <span className={className}>
      {display.toLocaleString(undefined, { maximumFractionDigits: 0 })}
    </span>
  );
}

/* ——— Stat card ——— */

export function StatCard({
  label,
  value,
  icon,
  foot,
  delay = 0,
}: {
  label: string;
  value: number | string;
  icon: ReactNode;
  foot?: string;
  delay?: number;
}) {
  return (
    <div className="stat-card reveal" style={{ "--delay": `${delay}ms` } as React.CSSProperties}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <p className="stat-value">
        {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
      </p>
      {foot ? <p className="stat-foot">{foot}</p> : null}
    </div>
  );
}

/* ——— Empty state ——— */

export function EmptyState({
  title,
  children,
  action,
  icon,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon ? <span className="empty-icon">{icon}</span> : null}
      <p className="text-[0.9rem] font-medium text-[#dbe7dd]">{title}</p>
      {children ? (
        <p className="max-w-md text-[0.75rem] leading-relaxed text-[#7c8e80]">
          {children}
        </p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/* ——— Skeleton ——— */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="table-shell p-4">
      <div className="grid gap-3">
        <Skeleton className="h-5 w-40" />
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-xl" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="hidden h-4 w-28 sm:block" />
            <Skeleton className="hidden h-4 w-20 md:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ——— Modal ——— */

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  description,
  children,
  onSubmit,
  submitLabel,
  busy = false,
  error,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  description?: string;
  children: ReactNode;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  submitLabel?: string;
  busy?: boolean;
  error?: string | null;
  footer?: ReactNode;
  size?: "md" | "lg";
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);

  // Keep the event handler fresh without re-running the open effect on every
  // keystroke. Re-running it used to steal focus back to the close button
  // after one character, making the form unusable.
  useEffect(() => {
    onCloseRef.current = onClose;
    busyRef.current = busy;
  }, [onClose, busy]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) {
        onCloseRef.current();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    const timer = window.setTimeout(() => {
      const focusable = panelRef.current?.querySelector<HTMLElement>(
        ".modal-body input:not([disabled]), .modal-body select:not([disabled]), .modal-body textarea:not([disabled]), .modal-body button:not([disabled]), .modal-body [href]",
      );
      focusable?.focus();
    }, 50);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(timer);
    };
  }, [open]);

  if (!open) return null;

  const body = (
    <>
      <div className="modal-body">
        {error ? (
          <div className="mb-3">
            <Banner tone="error">{error}</Banner>
          </div>
        ) : null}
        {children}
      </div>
      <div className="modal-foot">
        {footer ?? (
          <>
            <Button tone="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            {onSubmit ? (
              <Button type="submit" loading={busy}>
                {submitLabel ?? "Save"}
              </Button>
            ) : (
              <Button onClick={onClose}>Close</Button>
            )}
          </>
        )}
      </div>
    </>
  );

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={cn("modal-panel", size === "lg" && "modal-panel-wide")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="modal-head">
          <div>
            {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
            <h2 id={titleId} className="modal-title">
              {title}
            </h2>
            {description ? <p className="modal-copy">{description}</p> : null}
          </div>
          <IconButton label="Close dialog" onClick={onClose} disabled={busy}>
            <CloseIcon size={16} />
          </IconButton>
        </div>

        {onSubmit ? (
          <form onSubmit={onSubmit}>{body}</form>
        ) : (
          body
        )}
      </div>
    </div>
  );
}

/* ——— Confirm dialog ——— */

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Delete",
  busy = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      eyebrow="Confirm action"
      footer={
        <>
          <Button tone="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button tone="danger" onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-[0.82rem] leading-relaxed text-[#a7b7aa]">{description}</p>
    </Modal>
  );
}

/* ——— Copy button ——— */

export function CopyButton({
  value,
  label = "Copy",
  onCopied,
}: {
  value: string;
  label?: string;
  onCopied?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button tone="ghost" size="sm" onClick={copy}>
      {copied ? <CheckCircleIcon size={13} /> : <CopyIcon size={13} />}
      {copied ? "Copied" : label}
    </Button>
  );
}
