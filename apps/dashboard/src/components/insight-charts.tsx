/**
 * Funnel and retention views for Insights, and the series tag shared with trends.
 */

import { addMonths } from '@anately/core/time';
import { CirclePlay } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { bucketLabel, count, duration, percent } from '../format.ts';
import { href } from '../state.ts';
import { LineChart, SERIES } from './charts.tsx';

const letter = (i: number) => String.fromCharCode(65 + (i % 26));

/** A coloured letter that ties a series to its line and its query card. */
export function SeriesTag({ i }: { i: number }) {
  return (
    <span
      className="inline-grid size-5 flex-none place-items-center rounded-md bg-[color-mix(in_srgb,var(--tag)_16%,transparent)] text-[11px] font-bold text-[var(--tag)]"
      style={{ '--tag': SERIES[i % SERIES.length] } as CSSProperties}
    >
      {letter(i)}
    </span>
  );
}

/** A labelled headline number, optionally tagged with its series. */
export function InsightStat({
  label,
  value,
  hint,
  tag,
  large,
}: {
  label: string;
  value: string;
  hint?: ReactNode;
  tag?: number;
  large?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 truncate text-[12.5px] font-medium text-muted-foreground">
        {tag === undefined ? null : <SeriesTag i={tag} />}
        {label}
      </div>
      <div
        className={cn(
          'font-bold tracking-tight tabular-nums',
          large ? 'text-[40px] leading-tight' : 'text-2xl',
        )}
      >
        {value}
      </div>
      {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

export function StatRow({ children }: { children: ReactNode }) {
  return <div className="mb-5 flex flex-wrap gap-x-10 gap-y-4">{children}</div>;
}

// ── Funnel ──────────────────────────────────────────────

export interface FunnelStepView {
  label: string;
  /** The step's event, for linking to replays of people who dropped off. */
  event?: string;
  count: number;
  conversionFromStart: number;
  conversionFromPrevious: number;
  avgSecondsFromPrevious: number | null;
}

export interface FunnelBreakdownView {
  value: string;
  steps: FunnelStepView[];
}

function FunnelRates({ step, prev }: { step: FunnelStepView; prev: FunnelStepView | null }) {
  if (!prev) return <span className="text-muted-foreground">Entered the funnel</span>;
  const dropped = Math.max(0, prev.count - step.count);
  return (
    <>
      <span className="font-semibold text-primary">
        {percent(step.conversionFromPrevious, 1)} converted
      </span>
      <span className="text-bad">{count(dropped)} dropped</span>
      {step.avgSecondsFromPrevious !== null ? (
        <span className="text-muted-foreground">avg {duration(step.avgSecondsFromPrevious)}</span>
      ) : null}
      {dropped > 0 && prev.event && step.event ? (
        <a
          href={href('replays', { did: prev.event, not: step.event })}
          title={`Recorded sessions with ${prev.event} but no ${step.event}`}
          className="inline-flex items-center gap-1"
        >
          <CirclePlay className="size-3" />
          Watch drop-offs
        </a>
      ) : null}
    </>
  );
}

function FunnelColumn({
  step,
  prev,
  index,
  base,
  worst,
}: {
  step: FunnelStepView;
  prev: FunnelStepView | null;
  index: number;
  base: number;
  worst: boolean;
}) {
  const dropped = prev ? Math.max(0, prev.count - step.count) : 0;
  const share = step.count / base;
  return (
    <div className="grid min-w-0 content-start gap-2.5">
      <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold">
        <span className="grid size-5 flex-none place-items-center rounded-full bg-muted text-[11px]">
          {index + 1}
        </span>
        <span className="truncate" title={step.label}>
          {step.label}
        </span>
      </div>
      <div
        title={`${count(step.count)} people${prev ? `, ${count(dropped)} dropped` : ''}`}
        className={cn(
          'relative flex h-[260px] flex-col justify-end overflow-hidden rounded-[10px] border bg-[var(--surface-2)]',
          worst ? 'border-bad/40' : 'border-[var(--hairline)]',
        )}
      >
        {prev ? (
          <div
            className="border-t border-dashed border-bad/45 bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--bad)_16%,transparent)_0_5px,transparent_5px_10px)]"
            style={{ height: `${(dropped / base) * 100}%` }}
          />
        ) : null}
        <div
          className="relative bg-[linear-gradient(180deg,color-mix(in_srgb,var(--accent)_85%,#fff_15%),var(--accent))]"
          style={{ height: `${Math.max(step.count ? 1 : 0, share * 100)}%` }}
        >
          <span
            className={cn(
              'absolute inset-x-0 text-center text-[13px] font-bold',
              share > 0.82 ? 'top-2 text-primary-foreground' : '-top-6 text-foreground',
            )}
          >
            {percent(step.conversionFromStart, 1)}
          </span>
        </div>
      </div>
      <div className="grid gap-1">
        <div className="text-lg font-bold tabular-nums">
          {count(step.count)}
          <span className="text-sm font-normal text-muted-foreground"> people</span>
        </div>
        <div className="grid gap-0.5 text-xs">
          <FunnelRates step={step} prev={prev} />
        </div>
      </div>
    </div>
  );
}

function FunnelBreakdowns({
  steps,
  breakdowns,
}: {
  steps: FunnelStepView[];
  breakdowns: FunnelBreakdownView[];
}) {
  const num = 'px-3 py-2 text-right tabular-nums';
  return (
    <div className="mt-6">
      <h3 className="m-0 mb-2 text-sm font-semibold">Breakdown</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="px-3 py-2 text-left font-semibold">Segment</th>
              {steps.map((st, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: steps can share a label
                <th key={i} className={cn(num, 'font-semibold')}>
                  {st.label}
                </th>
              ))}
              <th className={cn(num, 'font-semibold')}>Conversion</th>
            </tr>
          </thead>
          <tbody>
            {breakdowns.map((b, bi) => {
              const bFirst = b.steps[0]?.count ?? 0;
              const conv = bFirst ? (b.steps[b.steps.length - 1]?.count ?? 0) / bFirst : 0;
              return (
                <tr key={b.value} className="border-b border-border last:border-0">
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <span
                        className="size-2.5 rounded-sm"
                        style={{ background: SERIES[bi % SERIES.length] }}
                      />
                      <code className="font-mono text-xs">{b.value}</code>
                    </span>
                  </td>
                  {b.steps.map((st, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: one cell per step, in order
                    <td key={i} className={num}>
                      <div className="font-semibold">{count(st.count)}</div>
                      <div className="text-xs text-muted-foreground">
                        {percent(st.conversionFromStart, 0)}
                      </div>
                    </td>
                  ))}
                  <td className={num}>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                        <span
                          className="block h-full bg-primary"
                          style={{ width: `${conv * 100}%` }}
                        />
                      </span>
                      {percent(conv, 1)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The step after which the most people were lost, by conversion from the previous step. */
function worstStep(steps: FunnelStepView[]): { i: number; rate: number } | null {
  let worst: { i: number; rate: number } | null = null;
  for (let i = 1; i < steps.length; i++) {
    const rate = steps[i]!.conversionFromPrevious;
    if (!worst || rate < worst.rate) worst = { i, rate };
  }
  return worst;
}

function FunnelStats({
  steps,
  windowSeconds,
}: {
  steps: FunnelStepView[];
  windowSeconds?: number;
}) {
  const first = steps[0]!;
  const last = steps[steps.length - 1]!;
  const totalDrop = Math.max(0, first.count - last.count);
  const avgThrough = steps
    .slice(1)
    .reduce((sum, step) => sum + (step.avgSecondsFromPrevious ?? 0), 0);
  return (
    <StatRow>
      <InsightStat
        label="Conversion"
        value={percent(first.count ? last.count / first.count : 0, 1)}
        hint={`${count(last.count)} of ${count(first.count)} people`}
      />
      <InsightStat label="Completed" value={count(last.count)} hint={last.label} />
      <InsightStat
        label="Drop-off"
        value={count(totalDrop)}
        hint={first.count ? `${percent(totalDrop / first.count, 1)} of starters` : undefined}
      />
      {avgThrough > 0 ? (
        <InsightStat
          label="Avg. time to convert"
          value={duration(avgThrough)}
          hint="first step → last step"
        />
      ) : null}
      {windowSeconds ? (
        <InsightStat label="Conversion window" value={duration(windowSeconds)} />
      ) : null}
    </StatRow>
  );
}

/** Headline numbers, vertical bars scaled to the first step with the drop-off hatched, then breakdowns. */
export function FunnelChart({
  steps,
  windowSeconds,
  breakdowns,
}: {
  steps: FunnelStepView[];
  windowSeconds?: number;
  breakdowns?: FunnelBreakdownView[];
}) {
  const base = Math.max(1, steps[0]!.count);
  const worst = worstStep(steps);
  return (
    <figure aria-label="Funnel" className="m-0">
      <FunnelStats steps={steps} windowSeconds={windowSeconds} />
      <div
        className="grid gap-4 pt-6"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      >
        {steps.map((step, i) => (
          <FunnelColumn
            // biome-ignore lint/suspicious/noArrayIndexKey: steps can repeat an event
            key={i}
            step={step}
            prev={i > 0 ? steps[i - 1]! : null}
            index={i}
            base={base}
            worst={worst?.i === i}
          />
        ))}
      </div>
      {worst && steps.length > 2 ? (
        <p className="mt-4 mb-0 rounded-lg bg-bad/8 px-3.5 py-2.5 text-[13px]">
          Biggest drop-off: into <strong>{steps[worst.i]!.label}</strong> (
          {percent(1 - worst.rate, 1)} of the previous step lost).
        </p>
      ) : null}
      {breakdowns?.length ? <FunnelBreakdowns steps={steps} breakdowns={breakdowns} /> : null}
    </figure>
  );
}

// ── Retention ───────────────────────────────────────────

export interface CohortView {
  start: number;
  size: number;
  counts: number[];
  rates: number[];
}

const PERIOD_MS: Record<string, number> = { day: 86_400_000, week: 7 * 86_400_000 };

/** Whether period `k` of a cohort starting at `start` has fully happened yet. */
function periodReached(start: number, k: number, period: string, now = Date.now()): boolean {
  const at =
    period === 'month' ? addMonths(start, k) : start + k * (PERIOD_MS[period] ?? PERIOD_MS.week!);
  return at <= now;
}

/** The last period any cohort has reached (0 when none has reached period 1). */
export function lastReached(
  cohorts: CohortView[],
  periods: number,
  period: string,
  now = Date.now(),
): number {
  let last = periods - 1;
  while (last > 0 && !cohorts.some((c) => periodReached(c.start, last, period, now))) last--;
  return last;
}

function HeatCell({
  rate,
  people,
  reached,
}: {
  rate: number;
  people: number | null;
  reached: boolean;
}) {
  const base = 'rounded-[5px] px-2 py-1.5 text-right text-[12.5px] tabular-nums';
  if (!reached)
    return (
      <td
        title="Not reached yet"
        className={cn(
          base,
          'bg-[repeating-linear-gradient(135deg,var(--surface-2)_0_4px,transparent_4px_8px)]',
        )}
      />
    );
  const heat = Math.round(Math.sqrt(Math.max(0, rate)) * 100);
  return (
    <td
      title={people === null ? undefined : `${count(people)} people`}
      className={cn(base, heat > 62 && 'text-primary-foreground')}
      style={{ background: `color-mix(in srgb, var(--accent) ${heat * 0.9}%, var(--surface-2))` }}
    >
      {percent(rate, rate < 0.1 && rate > 0 ? 1 : 0)}
    </td>
  );
}

export function RetentionGrid({
  cohorts,
  average,
  period,
  now,
}: {
  cohorts: CohortView[];
  average: number[];
  period: string;
  now: number;
}) {
  const p = period[0]!.toUpperCase();
  const reachedAny = (k: number) => cohorts.some((c) => periodReached(c.start, k, period, now));
  const label = 'px-2 py-1.5 text-left whitespace-nowrap';
  const num = 'px-2 py-1.5 text-right tabular-nums';
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-[3px] text-[13px]">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className={cn(label, 'font-semibold')}>Cohort</th>
            <th className={cn(num, 'font-semibold')}>People</th>
            {average.map((_, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: one column per period
              <th key={k} className={cn(num, 'font-semibold')}>
                {p}
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="font-semibold">
            <td className={label}>Average</td>
            <td className={num}>{count(cohorts.reduce((n, c) => n + c.size, 0))}</td>
            {average.map((r, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: one cell per period
              <HeatCell key={k} rate={r} people={null} reached={reachedAny(k)} />
            ))}
          </tr>
          {cohorts.map((c) => (
            <tr key={c.start}>
              <td className={label}>
                {bucketLabel(c.start, period === 'month' ? 'month' : 'day')}
              </td>
              <td className={num}>{count(c.size)}</td>
              {c.rates.map((r, k) => (
                <HeatCell
                  // biome-ignore lint/suspicious/noArrayIndexKey: one cell per period
                  key={k}
                  rate={r}
                  people={c.counts[k] ?? 0}
                  reached={periodReached(c.start, k, period, now)}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Average retention by period as a curve, stopping at the last period any cohort has reached. */
export function RetentionCurve({
  average,
  period,
  last,
}: {
  average: number[];
  period: string;
  last: number;
}) {
  if (last < 1) return null;
  const values = average.slice(0, last + 1);
  const p = period[0]!.toUpperCase();
  return (
    <LineChart
      buckets={values.map((_, i) => i)}
      series={[{ label: 'Retained', values }]}
      interval={period}
      height={200}
      labels={values.map((_, k) => `${p}${k}`)}
      format={(v) => percent(v, 0)}
      yMax={1}
      type="area"
    />
  );
}
