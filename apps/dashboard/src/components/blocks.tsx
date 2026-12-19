/**
 * Building blocks for React pages: page header, panel (with its SQL pane), and the
 * loading, empty and error states. The React counterparts of components/ui.ts.
 */

import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleAlert,
  Code,
  Copy,
  Inbox,
  type LucideIcon,
} from 'lucide-react';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { ApiError } from '../api.ts';
import { change, count } from '../format.ts';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="m-0 text-2xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">
          {title}
        </h1>
        {description ? <p className="mt-1 mb-0 text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function IconBox({ Icon, className }: { Icon: LucideIcon; className?: string }) {
  return (
    <span
      className={cn(
        'grid size-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary',
        className,
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}

/** A card with a title row. With "Show SQL" on, the queries behind it show underneath. */
export function Panel({
  title,
  subtitle,
  Icon,
  actions,
  sql,
  className,
  children,
}: {
  title?: string;
  subtitle?: ReactNode;
  Icon?: LucideIcon;
  actions?: ReactNode;
  sql?: string[];
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'mb-4 overflow-hidden rounded-xl border border-border bg-card shadow-xs',
        className,
      )}
    >
      {title || actions ? (
        <header className="flex min-h-12 items-center justify-between gap-3 px-[18px] pt-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon ? <IconBox Icon={Icon} /> : null}
            <div className="min-w-0">
              {title ? <h2 className="m-0 text-sm font-semibold">{title}</h2> : null}
              {subtitle ? (
                <p className="m-0 text-[12.5px] text-muted-foreground">{subtitle}</p>
              ) : null}
            </div>
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className="p-[18px]">{children}</div>
      {sql?.length ? <SqlPane queries={sql} /> : null}
    </section>
  );
}

export function SqlPane({ queries }: { queries: string[] }) {
  return (
    // Shown only while <html> has .show-sql (the SQL switch, or press s).
    <div className="sql-pane hidden border-t border-border bg-muted/50 px-[18px] py-3 [.show-sql_&]:block">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Code className="size-3.5" />
          {queries.length === 1 ? 'Query' : `${queries.length} queries`}
        </span>
        <CopyButton text={queries.join(';\n\n')} label="Copy SQL" />
      </div>
      {queries.map((q) => (
        <pre key={q} className="m-0 overflow-x-auto py-1 font-mono text-xs leading-relaxed">
          <code>{q.trim()}</code>
        </pre>
      ))}
    </div>
  );
}

export function CopyButton({
  text,
  label = 'Copy',
  Icon = Copy,
}: {
  text: string | (() => string);
  label?: string;
  Icon?: LucideIcon;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(typeof text === 'function' ? text() : text);
      setState('copied');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 1500);
  };
  return (
    <Button variant="ghost" size="sm" type="button" onClick={copy}>
      {state === 'copied' ? <Check /> : <Icon />}
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}
    </Button>
  );
}

const ROW_WIDTHS = [55, 50, 45, 40, 35, 30, 25, 20];

export function Loading({ label = 'Loading', rows = 6 }: { label?: string; rows?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      className="grid gap-3 rounded-xl border border-border bg-card p-[18px]"
    >
      <span className="sr-only">{label}</span>
      <Skeleton className="h-3 w-1/5" />
      {ROW_WIDTHS.slice(0, rows).map((w) => (
        <div key={w} className="flex justify-between gap-4">
          <Skeleton className="h-3" style={{ width: `${w}%` }} />
          <Skeleton className="h-3 w-[10%]" />
        </div>
      ))}
    </div>
  );
}

export function Empty({
  title,
  message,
  Icon = Inbox,
  action,
}: {
  title?: string;
  message: ReactNode;
  Icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-1.5 rounded-xl border border-dashed border-input bg-card/60 px-6 py-10 text-center text-muted-foreground">
      <span className="mb-1.5 grid size-[46px] place-items-center rounded-[14px] bg-primary/10 text-primary">
        <Icon className="size-[22px]" />
      </span>
      {title ? <h3 className="m-0 text-[15px] font-semibold text-foreground">{title}</h3> : null}
      <p className="m-0">{message}</p>
      {action ? <div className="mt-2.5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : String(error);
  const hint = error instanceof ApiError ? error.hint : undefined;
  return (
    <div
      role="alert"
      className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-destructive"
    >
      <CircleAlert className="mt-0.5 size-[18px] shrink-0" />
      <div>
        <p className="m-0 font-medium">{message}</p>
        {hint ? <p className="m-0 mt-1 text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

/** A labelled number: the React counterpart of kpiStat() in charts.ts. */
export function Stat({ label, value, hint }: { label: string; value: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-[12.5px] font-medium text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold tracking-tight tabular-nums">{value}</div>
      {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

/** A thin horizontal bar filled to `value` (0–1). */
export function Meter({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-muted', className)}>
      <span
        className="block h-full rounded-full bg-primary"
        style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }}
      />
    </div>
  );
}

/** A label above its control. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is the child
    <label className="grid gap-1.5">
      <span className="text-[13px] font-semibold">{label}</span>
      {children}
    </label>
  );
}

export interface KpiTile {
  label: string;
  value: string;
  sub?: ReactNode;
  tone?: 'good' | 'warn';
}

const KPI_TONE = { good: 'text-good', warn: 'text-warn' };

/** A row of headline numbers in one card. */
export function Kpis({ tiles }: { tiles: KpiTile[] }) {
  return (
    <dl className="m-0 mb-4 grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card shadow-xs lg:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">
      {tiles.map((t) => (
        <div
          key={t.label}
          className="grid content-start gap-1 border-border px-[18px] py-4 not-first:border-l max-lg:nth-[2n+1]:border-l-0 max-lg:nth-[n+3]:border-t"
        >
          <dt className="text-[12.5px] font-medium text-muted-foreground">{t.label}</dt>
          <dd
            className={cn(
              'm-0 text-[26px] leading-tight font-bold tracking-tight tabular-nums',
              t.tone && KPI_TONE[t.tone],
            )}
          >
            {t.value}
          </dd>
          {t.sub ? <span className="text-xs text-muted-foreground">{t.sub}</span> : null}
        </div>
      ))}
    </dl>
  );
}

/** A copyable snippet. */
export function CodeBlock({ code }: { code: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-border bg-secondary/60 py-2 pr-2 pl-3.5">
      <pre className="m-0 min-w-0 flex-1 overflow-x-auto py-1 font-mono text-xs leading-relaxed text-secondary-foreground">
        <code>{code}</code>
      </pre>
      <CopyButton text={code} />
    </div>
  );
}

/** A segmented control for switching between a few views of the same data. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; Icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="tablist" className="inline-flex gap-0.5 rounded-lg bg-muted p-[3px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          data-slot="segment"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground [&_svg]:size-3.5',
            o.value === value && 'bg-card text-foreground shadow-xs',
          )}
        >
          {o.Icon ? <o.Icon /> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Change vs the previous period: ↑ 12% in green, ↓ 8% in red. */
export function Delta({ now, before }: { now: number; before: number }) {
  const c = change(now, before);
  if (!c) return now > 0 ? <span className="text-muted-foreground">new</span> : null;
  const Arrow = c.direction === 'up' ? ArrowUp : c.direction === 'down' ? ArrowDown : null;
  return (
    <span
      title={`${count(before)} in the previous period`}
      className={cn(
        'inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums',
        c.direction === 'up' && 'text-good',
        c.direction === 'down' && 'text-bad',
      )}
    >
      {Arrow ? <Arrow className="size-3" /> : null}
      {c.text.replace(/^[+−]/, '')}
    </span>
  );
}

/** An initials avatar. */
export function Avatar({ title, text, size = 28 }: { title: string; text: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      title={title}
      className="grid shrink-0 place-items-center rounded-full bg-muted font-bold tracking-wide text-foreground"
      style={
        {
          width: size,
          height: size,
          fontSize: Math.round(size * 0.4),
        } as CSSProperties
      }
    >
      {text}
    </span>
  );
}
