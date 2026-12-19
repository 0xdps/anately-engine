/**
 * Charts as React SVG, drawn at the container's real pixel width so text and strokes stay
 * crisp. Series colours are the colours of bottle glass: float green, cobalt, amber, ruby.
 * The funnel and retention charts are still in charts.ts until Insights is ported.
 */

import { type MouseEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { bucketLabel, count, percent } from '../format.ts';

export const SERIES = [
  'var(--accent)',
  'var(--cobalt)',
  'var(--amber)',
  'var(--ruby)',
  'var(--teal)',
  'var(--smoke)',
];
const color = (i: number) => SERIES[i % SERIES.length]!;

export interface LineSeries {
  label: string;
  values: number[];
  /** The same series over the previous period, drawn dashed. Aligned by index. */
  previous?: number[];
}

export type ChartType = 'line' | 'area' | 'bar';

/** Round a step up to 1, 2 or 5 × 10^n so axis labels are whole, readable numbers. */
function niceStep(raw: number): number {
  if (raw <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(raw));
  const f = raw / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp;
}

export function ticks(dataMax: number, fixedMax?: number): number[] {
  if (fixedMax) return [0, 0.25, 0.5, 0.75, 1].map((t) => t * fixedMax);
  const step = dataMax <= 4 ? 1 : niceStep(dataMax / 4);
  const out = [0];
  while (out[out.length - 1]! < dataMax) out.push(out[out.length - 1]! + step);
  if (out.length < 2) out.push(step);
  return out;
}

/** The element's width, kept current with a ResizeObserver. */
function useWidth<T extends HTMLElement>(initial = 760) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = (w: number) => w >= 40 && setWidth(Math.round(w));
    set(el.getBoundingClientRect().width);
    let frame = 0;
    const observer = new ResizeObserver((entries) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => set(entries[0]?.contentRect.width ?? 0));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const linePath = (values: number[], x: (i: number) => number, y: (v: number) => number) =>
  values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

function Swatch({ i, dashed }: { i?: number; dashed?: boolean }) {
  return dashed ? (
    <span className="inline-block w-3.5 border-t-2 border-dashed border-muted-foreground" />
  ) : (
    <span
      className="inline-block size-2.5 shrink-0 rounded-[3px]"
      style={{ background: color(i ?? 0) }}
    />
  );
}

function Change({ now, before }: { now: number; before: number }) {
  if (!before) return null;
  const c = (now - before) / before;
  return (
    <span
      className={cn('font-semibold', Math.abs(c) >= 0.005 && (c > 0 ? 'text-good' : 'text-bad'))}
    >
      {`${c >= 0 ? '+' : '−'}${Math.abs(c * 100).toFixed(0)}%`}
    </span>
  );
}

interface Geometry {
  W: number;
  H: number;
  n: number;
  pad: { top: number; right: number; bottom: number; left: number };
  innerW: number;
  innerH: number;
  band: number;
  x: (i: number) => number;
  y: (v: number) => number;
  tickValues: number[];
}

function geometry(
  W: number,
  H: number,
  n: number,
  series: LineSeries[],
  type: ChartType,
  fmt: (v: number) => string,
  yMax?: number,
): Geometry {
  const all = series.flatMap((s) => [...s.values, ...(s.previous ?? [])]);
  const tickValues = ticks(Math.max(0, ...all), yMax);
  const max = tickValues[tickValues.length - 1]! || 1;
  const longest = Math.max(...tickValues.map((t) => fmt(t).length));
  const pad = { top: 14, right: 16, bottom: 28, left: Math.max(32, longest * 7 + 14) };
  const innerW = Math.max(10, W - pad.left - pad.right);
  const innerH = H - pad.top - pad.bottom;
  const band = innerW / Math.max(1, n);
  const x = (i: number) =>
    type === 'bar'
      ? pad.left + band * (i + 0.5)
      : pad.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => pad.top + innerH - (Math.min(v, max) / max) * innerH;
  return { W, H, n, pad, innerW, innerH, band, x, y, tickValues };
}

function Bars({ g, series }: { g: Geometry; series: LineSeries[] }) {
  const groups = series.length;
  const bw = Math.max(2, Math.min(32, (g.band * 0.72) / groups));
  return series.flatMap((line, si) =>
    line.values.flatMap((v, i) => {
      const bx = g.x(i) - (bw * groups) / 2 + si * bw;
      const w = Math.max(1, bw - 1);
      const pv = line.previous?.[i];
      return [
        pv !== undefined ? (
          <rect
            // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its series and bucket
            key={`p${si}-${i}`}
            x={bx + 0.5}
            y={g.y(pv)}
            width={w}
            height={Math.max(0, g.y(0) - g.y(pv))}
            fill="none"
            stroke={color(si)}
            strokeDasharray="3 3"
            opacity={0.5}
          />
        ) : null,
        <rect
          // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its series and bucket
          key={`b${si}-${i}`}
          x={bx + 0.5}
          y={g.y(v)}
          width={w}
          height={Math.max(0, g.y(0) - g.y(v))}
          rx={Math.min(3, bw / 3)}
          fill={color(si)}
        />,
      ];
    }),
  );
}

function Lines({
  g,
  series,
  type,
  id,
}: {
  g: Geometry;
  series: LineSeries[];
  type: ChartType;
  id: string;
}) {
  return series.map((line, si) => {
    const d = linePath(line.values, g.x, g.y);
    const fill = (type === 'area' || (si === 0 && series.length === 1)) && line.values.length > 1;
    const last = g.x(line.values.length - 1).toFixed(1);
    return (
      <g key={line.label}>
        <defs>
          <linearGradient id={`${id}-g${si}`} x1={0} x2={0} y1={0} y2={1}>
            <stop offset="0%" stopColor={color(si)} stopOpacity={si === 0 ? 0.22 : 0.12} />
            <stop offset="100%" stopColor={color(si)} stopOpacity={0} />
          </linearGradient>
        </defs>
        {line.previous?.length ? (
          <path
            d={linePath(line.previous.slice(0, g.n), g.x, g.y)}
            fill="none"
            stroke={color(si)}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            opacity={0.45}
          />
        ) : null}
        {fill ? (
          <path
            d={`${d} L${last},${g.y(0)} L${g.x(0).toFixed(1)},${g.y(0)} Z`}
            fill={`url(#${id}-g${si})`}
          />
        ) : null}
        <path
          d={d}
          fill="none"
          stroke={color(si)}
          strokeWidth={2.25}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {g.n <= 1 ? (
          <circle cx={g.x(0)} cy={g.y(line.values[0] ?? 0)} r={4} fill={color(si)} />
        ) : null}
      </g>
    );
  });
}

function Axes({
  g,
  label,
  type,
  fmt,
}: {
  g: Geometry;
  label: (i: number) => string;
  type: ChartType;
  fmt: (v: number) => string;
}) {
  const every = Math.max(1, Math.ceil(g.n / Math.max(2, Math.floor(g.innerW / 72))));
  const anchor = (i: number) =>
    type === 'bar' ? 'middle' : i === 0 ? 'start' : i === g.n - 1 ? 'end' : 'middle';
  const showLabel = (i: number) =>
    i % every === 0 || (type !== 'bar' && i === g.n - 1 && (g.n - 1) % every > every / 2);
  const axis = 'fill-muted-foreground text-[11px] tabular-nums';
  return (
    <>
      {g.tickValues.map((v, i) => (
        <g key={v}>
          <line
            x1={g.pad.left}
            x2={g.W - g.pad.right}
            y1={g.y(v)}
            y2={g.y(v)}
            stroke={i === 0 ? 'var(--hairline-strong)' : 'var(--hairline)'}
            strokeDasharray={i === 0 ? undefined : '2 4'}
          />
          <text x={g.pad.left - 10} y={g.y(v) + 4} textAnchor="end" className={axis}>
            {fmt(v)}
          </text>
        </g>
      ))}
      {Array.from({ length: g.n }, (_, i) =>
        showLabel(i) ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: one label per bucket
          <text key={i} x={g.x(i)} y={g.H - 8} textAnchor={anchor(i)} className={axis}>
            {label(i)}
          </text>
        ) : null,
      )}
    </>
  );
}

function Readout({
  i,
  g,
  series,
  label,
  fmt,
}: {
  i: number;
  g: Geometry;
  series: LineSeries[];
  label: (i: number) => string;
  fmt: (v: number) => string;
}) {
  const cx = g.x(i);
  const hasPrevious = series.some((s) => s.previous?.length);
  return (
    <div
      className="pointer-events-none absolute top-2 z-10 grid min-w-[170px] gap-1 rounded-[10px] border border-border bg-card px-2.5 py-2 text-[12.5px] whitespace-nowrap shadow-md"
      style={{
        left: cx,
        transform: cx > g.W * 0.62 ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)',
      }}
    >
      <strong>{label(i)}</strong>
      {series.map((line, si) => (
        <span key={line.label} className="flex items-center gap-1.5">
          <Swatch i={si} />
          <span className="flex-1 text-muted-foreground">{line.label}</span>
          <span className="font-semibold tabular-nums">{fmt(line.values[i] ?? 0)}</span>
          {line.previous ? (
            <Change now={line.values[i] ?? 0} before={line.previous[i] ?? 0} />
          ) : null}
        </span>
      ))}
      {hasPrevious ? (
        <span className="text-muted-foreground">
          Previous: {series.map((l) => (l.previous ? fmt(l.previous[i] ?? 0) : '–')).join(' · ')}
        </span>
      ) : null}
    </div>
  );
}

/** A multi-series time chart (line, area or bars) with a hover readout and optional previous-period overlay. */
export function LineChart({
  buckets,
  series,
  interval,
  height = 260,
  type = 'line',
  labels,
  format: fmt = count,
  yMax,
  legend = true,
}: {
  buckets: number[];
  series: LineSeries[];
  interval: string;
  height?: number;
  type?: ChartType;
  /** X labels to use instead of formatting `buckets`. */
  labels?: string[];
  /** Format for axis ticks and the readout. Default: counts. */
  format?: (n: number) => string;
  /** Fixed top of the y axis (e.g. 1 for rates). */
  yMax?: number;
  /** Hide the legend even with several series. */
  legend?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = Math.max(buckets.length, labels?.length ?? 0, ...series.map((s) => s.values.length));
  const label = (i: number) => labels?.[i] ?? bucketLabel(buckets[i] ?? 0, interval);
  const g = geometry(W, height, n, series, type, fmt, yMax);
  const hasPrevious = series.some((s) => s.previous?.length);

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i =
      type === 'bar'
        ? Math.floor((px - g.pad.left) / g.band)
        : Math.round(((px - g.pad.left) / g.innerW) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <div className="relative">
      <div ref={ref} className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${height}`}
          width={W}
          height={height}
          role="img"
          aria-label={series.map((s) => s.label).join(', ')}
          className="block max-w-full overflow-visible"
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          <Axes g={g} label={label} type={type} fmt={fmt} />
          {type === 'bar' ? (
            <Bars g={g} series={series} />
          ) : (
            <Lines g={g} series={series} type={type} id={id} />
          )}
          {hover !== null ? (
            <>
              <line
                x1={g.x(hover)}
                x2={g.x(hover)}
                y1={g.pad.top}
                y2={g.pad.top + g.innerH}
                stroke="var(--hairline-strong)"
              />
              {type === 'bar'
                ? null
                : series.map((s, si) => (
                    <circle
                      key={s.label}
                      cx={g.x(hover)}
                      cy={g.y(s.values[hover] ?? 0)}
                      r={4}
                      fill="var(--surface)"
                      stroke={color(si)}
                      strokeWidth={2.25}
                    />
                  ))}
            </>
          ) : null}
          <rect
            x={g.pad.left}
            y={g.pad.top}
            width={g.innerW}
            height={g.innerH}
            fill="transparent"
            className="cursor-crosshair"
          />
        </svg>
      </div>
      {hover !== null ? <Readout i={hover} g={g} series={series} label={label} fmt={fmt} /> : null}
      {legend && (series.length > 1 || hasPrevious) ? (
        <ul className="m-0 mt-2.5 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[12.5px] text-muted-foreground">
          {series.map((s, i) => (
            <li key={s.label} className="flex items-center gap-1.5">
              <Swatch i={i} />
              {s.label}
            </li>
          ))}
          {hasPrevious ? (
            <li className="flex items-center gap-1.5">
              <Swatch dashed />
              Previous period
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

/** A tiny trend line with a soft fill, for KPI tiles and cards. */
export function Sparkline({
  values,
  previous,
  height = 36,
  stroke = SERIES[0]!,
}: {
  values: number[];
  previous?: number[];
  height?: number;
  stroke?: string;
}) {
  const id = useId().replace(/:/g, '');
  const W = 120;
  const max = Math.max(1, ...values, ...(previous ?? []));
  const n = values.length;
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => 2 + (height - 4) - (v / max) * (height - 4);
  const d = linePath(values, x, y);
  const line = { fill: 'none', stroke, vectorEffect: 'non-scaling-stroke' as const };
  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="block w-full overflow-visible"
      style={{ height }}
    >
      <defs>
        <linearGradient id={id} x1={0} x2={0} y1={0} y2={1}>
          <stop offset="0%" stopColor={stroke} stopOpacity={0.25} />
          <stop offset="100%" stopColor={stroke} stopOpacity={0} />
        </linearGradient>
      </defs>
      {previous?.length ? (
        <path
          d={linePath(previous.slice(0, n), x, y)}
          {...line}
          strokeWidth={1}
          strokeDasharray="3 3"
          opacity={0.4}
        />
      ) : null}
      {n > 1 ? <path d={`${d} L${W},${height} L0,${height} Z`} fill={`url(#${id})`} /> : null}
      <path d={d} {...line} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export interface BarRow {
  label: string;
  value: number;
  secondary?: number;
  href?: string;
}

const barGrid = 'grid grid-cols-[minmax(0,1fr)_68px_60px] items-center gap-2';

/** Horizontal bars behind each row, scaled to the largest value. */
export function BarList({
  rows,
  headers,
  decorate,
  display,
  limit = 8,
}: {
  rows: BarRow[];
  headers: [string, string, string?];
  /** Content shown before the label (a flag or icon). */
  decorate?: (label: string) => ReactNode;
  /** Display text for a label. */
  display?: (label: string) => string;
  /** Rows shown before "Show all". */
  limit?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  const shown = expanded ? rows : rows.slice(0, limit);
  return (
    <div className="bar-list">
      <div
        className={cn(
          barGrid,
          'px-2.5 pb-1.5 text-[11.5px] font-semibold tracking-wide text-muted-foreground uppercase',
        )}
      >
        <span>{headers[0]}</span>
        <span className="text-right">{headers[1]}</span>
        {headers[2] ? <span className="text-right">{headers[2]}</span> : null}
      </div>
      {shown.map((r) => {
        const text = display ? display(r.label) : r.label;
        const inner = (
          <>
            <span
              className="absolute inset-y-0.5 left-0 rounded-md bg-primary/13 transition-[width] duration-300"
              style={{ width: `${Math.max(1, (r.value / max) * 100)}%` }}
            />
            {decorate ? <span className="relative shrink-0">{decorate(r.label)}</span> : null}
            <span className="relative truncate">{text}</span>
          </>
        );
        const labelClass =
          'relative flex min-w-0 items-center gap-2 px-2.5 py-1.5 text-foreground no-underline';
        return (
          <div
            key={r.label}
            className={cn(barGrid, 'rounded-[7px] pr-2.5 hover:bg-muted/60')}
            title={`${text}: ${count(r.value)} (${percent(total ? r.value / total : 0, 0)})`}
          >
            {r.href ? (
              <a href={r.href} className={cn(labelClass, 'hover:no-underline')}>
                {inner}
              </a>
            ) : (
              <span className={labelClass}>{inner}</span>
            )}
            <span className="text-right tabular-nums">{count(r.value)}</span>
            {r.secondary !== undefined ? (
              <span className="text-right text-muted-foreground tabular-nums">
                {count(r.secondary)}
              </span>
            ) : null}
          </div>
        );
      })}
      {rows.length > limit ? (
        <button
          type="button"
          data-slot="link-button"
          onClick={() => setExpanded(!expanded)}
          className="mt-1.5 ml-2.5 cursor-pointer text-[13px] font-semibold text-primary hover:underline"
        >
          {expanded ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      ) : null}
    </div>
  );
}
