/**
 * Insights: saved analyses (library), and the analysis workspace — a query
 * rail on the left, the chart on the right, re-run automatically as you edit.
 *
 * Routes:
 *   #/insights                  — library of saved analyses
 *   #/insights/new[/:kind]      — create
 *   #/insights/:kind?spec=…     — ephemeral run (agent / share links)
 *   #/insights/:key             — open a saved analysis
 */

import type { FunnelResult } from '@anately/core/insights/funnel';
import type { RetentionResult } from '@anately/core/insights/retention';
import type { TrendsResult } from '@anately/core/insights/trends';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  ChartArea,
  ChartColumn,
  ChartLine,
  ChevronDown,
  ChevronLeft,
  Copy,
  Filter,
  Hash,
  Link,
  type LucideIcon,
  Plus,
  Repeat,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useReducer, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApi, usePost } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { api } from '../api.ts';
import {
  CopyButton,
  Empty,
  ErrorState,
  Field,
  Loading,
  PageHeader,
  Panel,
  Segmented,
} from '../components/blocks.tsx';
import { type ChartType, LineChart, SERIES, Sparkline } from '../components/charts.tsx';
import { previousRange } from '../components/date-range.ts';
import {
  builder,
  type Kind,
  type SeriesSpec,
  type Spec,
  type StepSpec,
  sanitizeSpec,
} from '../components/insight-builder.ts';
import {
  type CohortView,
  FunnelChart,
  InsightStat,
  lastReached,
  RetentionCurve,
  RetentionGrid,
  SeriesTag,
  StatRow,
} from '../components/insight-charts.tsx';
import { INSIGHT_PROMPT } from '../components/prompts.ts';
import { toast } from '../components/ui.ts';
import { h, mount } from '../dom.ts';
import { ago, count, percent } from '../format.ts';
import { Legacy } from '../shell/legacy.tsx';
import { go, href, prefs, type Route, scope } from '../state.ts';

const KINDS: Kind[] = ['trends', 'funnel', 'retention'];
const KIND_LABEL: Record<Kind, string> = {
  trends: 'Trends',
  funnel: 'Funnel',
  retention: 'Retention',
};
const KIND_ICON: Record<Kind, LucideIcon> = {
  trends: ChartLine,
  funnel: Filter,
  retention: Repeat,
};
const KIND_BLURB: Record<Kind, string> = {
  trends: 'Counts, uniques or sums of any event over time.',
  funnel: 'How many people complete a sequence of steps.',
  retention: 'How many people come back after their first visit.',
};

const DEFAULTS: Record<Kind, Spec> = {
  trends: { series: [{ event: '$pageview', math: 'total' }], interval: 'day' },
  funnel: { steps: [{ event: '$pageview' }, { event: '' }], window: '7d' },
  retention: {
    cohortEvent: { event: '$pageview' },
    returnEvent: { event: '$pageview' },
    period: 'week',
    periods: 8,
  },
};

interface SavedInsight {
  key: string;
  name: string;
  description: string;
  kind: Kind;
  spec: Spec;
  updatedAt: string;
}

interface RunResult extends Record<string, unknown> {
  summary: string;
  sql: string[];
}

type View = ChartType | 'number';

function KindChip({ kind }: { kind: Kind }) {
  const Icon = KIND_ICON[kind];
  return (
    <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
      <Icon className="size-3.5 text-primary" />
      {KIND_LABEL[kind]}
    </span>
  );
}

// ── Results ─────────────────────────────────────────────

function TrendsStats({
  r,
  previous,
  large,
}: {
  r: TrendsResult;
  previous: TrendsResult | null;
  large: boolean;
}) {
  return (
    <StatRow>
      {r.series.map((s, i) => {
        const before = previous?.series[i]?.total;
        const c = before ? (s.total - before) / before : null;
        const Arrow = c !== null && c > 0 ? ArrowUp : ArrowDown;
        const hint =
          c === null ? (
            `by ${r.interval}`
          ) : (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 font-semibold',
                Math.abs(c) >= 0.005 && (c > 0 ? 'text-good' : 'text-bad'),
              )}
            >
              <Arrow className="size-3" />
              {Math.abs(c * 100).toFixed(0)}% vs previous
            </span>
          );
        return (
          <InsightStat
            // biome-ignore lint/suspicious/noArrayIndexKey: series are positional (A, B, C…)
            key={i}
            label={s.label}
            value={count(s.total)}
            hint={hint}
            tag={i}
            large={large}
          />
        );
      })}
    </StatRow>
  );
}

function SeriesTable({ r, previous }: { r: TrendsResult; previous: TrendsResult | null }) {
  const num = 'px-3 py-2 text-right tabular-nums';
  return (
    <table className="mt-4 w-full border-collapse text-[13px]">
      <thead>
        <tr className="border-b border-border text-xs text-muted-foreground">
          <th className="px-3 py-2 text-left font-semibold">Series</th>
          <th className="px-3 py-2 text-left font-semibold">Trend</th>
          <th className={cn(num, 'font-semibold')}>Total</th>
          <th className={cn(num, 'font-semibold')}>Previous</th>
          <th className={cn(num, 'font-semibold')}>Change</th>
        </tr>
      </thead>
      <tbody>
        {r.series.map((s, i) => {
          const before = previous?.series[i]?.total;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: series are positional
            <tr key={i} className="border-b border-border last:border-0">
              <td className="px-3 py-2">
                <span className="flex items-center gap-2">
                  <SeriesTag i={i} />
                  {s.label}
                </span>
              </td>
              <td className="w-40 px-3 py-2">
                <Sparkline values={s.values} height={22} stroke={SERIES[i % SERIES.length]} />
              </td>
              <td className={num}>{count(s.total)}</td>
              <td className={num}>{before === undefined ? '–' : count(before)}</td>
              <td className={cn(num, before && (s.total >= before ? 'text-good' : 'text-bad'))}>
                {before
                  ? `${s.total >= before ? '+' : '−'}${Math.abs(((s.total - before) / before) * 100).toFixed(0)}%`
                  : '–'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TrendsView({
  r,
  previous,
  view,
}: {
  r: TrendsResult;
  previous: TrendsResult | null;
  view: View;
}) {
  if (view === 'number') return <TrendsStats r={r} previous={previous} large />;
  return (
    <>
      <TrendsStats r={r} previous={previous} large={false} />
      <LineChart
        buckets={r.buckets}
        series={r.series.map((s, i) => ({
          label: s.label,
          values: s.values,
          previous: previous?.series[i]?.values,
        }))}
        interval={r.interval}
        height={320}
        type={view}
      />
      {r.series.length > 1 || previous ? <SeriesTable r={r} previous={previous} /> : null}
    </>
  );
}

function RetentionView({ r }: { r: RetentionResult }) {
  if (!r.cohorts.length)
    return <Empty Icon={Repeat} message="No one in any cohort for this period." />;
  const now = Date.now();
  const cohorts = r.cohorts as CohortView[];
  const last = lastReached(cohorts, r.average.length, r.period, now);
  const p = r.period[0]!.toUpperCase();
  return (
    <>
      <StatRow>
        <InsightStat
          label={`Retained at ${p}1`}
          value={r.average.length > 1 && last >= 1 ? percent(r.average[1] ?? 0, 1) : '–'}
          hint={`of people come back the next ${r.period}`}
        />
        {last > 1 ? (
          <InsightStat
            label={`Retained at ${p}${last}`}
            value={percent(r.average[last] ?? 0, 1)}
            hint={`latest ${r.period} any cohort has reached`}
          />
        ) : null}
        <InsightStat
          label="People in cohorts"
          value={count(r.cohorts.reduce((n, c) => n + c.size, 0))}
          hint={`${r.cohorts.length} ${r.period}ly cohorts`}
        />
      </StatRow>
      <RetentionCurve average={r.average} period={r.period} last={last} />
      <RetentionGrid cohorts={cohorts} average={r.average} period={r.period} now={now} />
    </>
  );
}

function ResultView({ kind, run, view }: { kind: Kind; run: Run; view: View }) {
  if (kind === 'trends')
    return (
      <TrendsView r={run.result as unknown as TrendsResult} previous={run.previous} view={view} />
    );
  if (kind === 'retention') return <RetentionView r={run.result as unknown as RetentionResult} />;
  const f = run.result as unknown as FunnelResult;
  if (!f.steps[0]?.count)
    return <Empty Icon={Filter} message="No one did the first step in this period." />;
  return <FunnelChart steps={f.steps} windowSeconds={f.windowSeconds} breakdowns={f.breakdowns} />;
}

// ── Running ─────────────────────────────────────────────

interface Run {
  result: RunResult;
  previous: TrendsResult | null;
  at: Date;
}

function ready(kind: Kind, spec: Spec): boolean {
  if (kind === 'funnel') return (spec.steps as StepSpec[]).every((s) => s.event);
  if (kind === 'trends')
    return (spec.series as SeriesSpec[]).every(
      (s) => s.event && ((s.math !== 'sum' && s.math !== 'avg') || s.property),
    );
  return Boolean((spec.cohortEvent as StepSpec).event && (spec.returnEvent as StepSpec).event);
}

function querySpec(kind: Kind, spec: Spec) {
  const sc = scope();
  const cleaned = sanitizeSpec(kind, spec);
  return {
    kind,
    ...cleaned,
    from: cleaned.from ?? sc.from,
    to: cleaned.to ?? sc.to,
    project: sc.project,
  };
}

async function runQuery(kind: Kind, spec: Spec): Promise<Run> {
  const body = querySpec(kind, spec);
  const prev =
    kind === 'trends' && prefs.compare
      ? previousRange(String(body.from), body.to ? String(body.to) : null)
      : null;
  const [result, previous] = await Promise.all([
    api.post<RunResult>('/api/query', body),
    prev
      ? api
          .post<TrendsResult>('/api/query', { ...body, from: prev.from, to: prev.to })
          .catch(() => null)
      : Promise.resolve(null),
  ]);
  return { result, previous, at: new Date() };
}

/** Runs the spec after each edit (debounced), keeping only the newest answer. */
function useRun(kind: Kind, spec: Spec, edits: number, onDone: () => void) {
  const [state, setState] = useState<{ run?: Run; error?: unknown; running: boolean }>({
    running: false,
  });
  const id = useRef(0);
  const isReady = ready(kind, spec);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `edits` counts changes to the mutable spec
  useEffect(() => {
    if (!isReady) return;
    const timer = setTimeout(
      () => {
        const mine = ++id.current;
        setState((s) => ({ ...s, running: true }));
        runQuery(kind, spec).then(
          (run) => {
            if (mine !== id.current) return;
            setState({ run, running: false });
            onDone();
          },
          (error: unknown) => mine === id.current && setState({ error, running: false }),
        );
      },
      edits === 0 ? 0 : 450,
    );
    return () => clearTimeout(timer);
  }, [edits, isReady]);
  return { ...state, ready: isReady };
}

// ── Editor ──────────────────────────────────────────────

interface EditorOptions {
  mode: 'new' | 'saved' | 'ephemeral';
  kind: Kind;
  insightKey?: string;
  name?: string;
  description?: string;
  spec: Spec;
  route: Route;
}

function SaveDialog({
  options,
  spec,
  open,
  onOpenChange,
}: {
  options: EditorOptions;
  spec: Spec;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [title, setTitle] = useState(options.name ?? '');
  const [description, setDescription] = useState(options.description ?? '');
  const saved = options.mode === 'saved';
  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!title.trim()) return toast('Add a title', 'error');
    try {
      const r = await api.post<{ key: string }>('/api/insights', {
        project: scope().project,
        key: saved ? options.insightKey : undefined,
        name: title.trim(),
        description: description.trim(),
        kind: options.kind,
        spec: sanitizeSpec(options.kind, spec),
      });
      onOpenChange(false);
      toast(saved ? 'Changes saved' : 'Saved to library');
      go(`insights/${r.key}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{saved ? 'Save changes' : 'Save analysis'}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={save}>
          <Field label="Title">
            <Input
              required
              autoFocus
              placeholder="e.g. Daily active users"
              aria-label="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field label="Description">
            <Textarea
              rows={3}
              placeholder="What question does this answer? Agents read this too."
              aria-label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Save />
              {saved ? 'Save changes' : 'Save to library'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditorActions({
  options,
  spec,
  onSave,
}: {
  options: EditorOptions;
  spec: Spec;
  onSave: () => void;
}) {
  const agentPrompt = () => {
    const { kind: _k, project: _p, ...rest } = querySpec(options.kind, spec);
    return `Using the Anately MCP tool query_${options.kind}, run ${JSON.stringify(rest)} and explain what it shows.`;
  };
  const remove = async () => {
    if (!confirm('Delete this saved analysis?')) return;
    await api.delete(`/api/insights/${encodeURIComponent(options.insightKey!)}`, {
      project: scope().project,
    });
    toast('Deleted');
    go('insights');
  };
  return (
    <>
      <CopyButton text={agentPrompt} label="Agent prompt" Icon={Bot} />
      <CopyButton text={() => location.href} label="Link" Icon={Link} />
      {options.mode === 'saved' ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Delete analysis"
          title="Delete analysis"
          onClick={remove}
        >
          <Trash2 />
        </Button>
      ) : null}
      <Button onClick={onSave}>
        <Save />
        {options.mode === 'saved' ? 'Save changes' : 'Save'}
      </Button>
    </>
  );
}

const VIEWS: { value: View; label: string; Icon: LucideIcon }[] = [
  { value: 'line', label: 'Line', Icon: ChartLine },
  { value: 'area', label: 'Area', Icon: ChartArea },
  { value: 'bar', label: 'Bar', Icon: ChartColumn },
  { value: 'number', label: 'Number', Icon: Hash },
];
const INTERVALS = ['hour', 'day', 'week', 'month'].map((v) => ({
  value: v,
  label: v[0]!.toUpperCase() + v.slice(1),
}));

function CanvasToolbar({
  kind,
  spec,
  view,
  setView,
  onEdit,
  status,
}: {
  kind: Kind;
  spec: Spec;
  view: View;
  setView: (v: View) => void;
  onEdit: () => void;
  status: string;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {kind === 'trends' ? (
        <>
          <Segmented options={VIEWS} value={view} onChange={setView} />
          <Segmented
            options={INTERVALS}
            value={String(spec.interval ?? 'day')}
            onChange={(v) => {
              spec.interval = v;
              onEdit();
            }}
          />
        </>
      ) : (
        <span className="text-xs text-muted-foreground">
          {kind === 'funnel'
            ? 'Counts unique people who did each step in order.'
            : 'Cohorts by the period of each person’s first event.'}
        </span>
      )}
      <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
        {status}
      </span>
    </div>
  );
}

/** The legacy query builder, re-rendering itself in place; `onEdit` fires after every change. */
function QueryRail({
  kind,
  spec,
  onEdit,
  onRun,
}: {
  kind: Kind;
  spec: Spec;
  onEdit: () => void;
  onRun: () => void;
}) {
  const [form] = useState(() => {
    const el = h('form', { class: 'builder' });
    const update = () => {
      mount(el, builder(kind, spec, update, scope().project));
      onEdit();
    };
    mount(el, builder(kind, spec, update, scope().project));
    // Text and number inputs inside filters change without a structural update.
    el.addEventListener('change', onEdit);
    el.addEventListener('submit', (e) => {
      e.preventDefault();
      onRun();
    });
    return el;
  });
  return <Legacy render={() => form} />;
}

function Output({ kind, run, view }: { kind: Kind; run: ReturnType<typeof useRun>; view: View }) {
  if (!run.ready)
    return (
      <Empty
        Icon={KIND_ICON[kind]}
        title="Almost there"
        message={
          kind === 'funnel'
            ? 'Pick an event for every step to see the funnel.'
            : 'Pick an event to see results.'
        }
      />
    );
  if (run.error && !run.running) return <ErrorState error={run.error} />;
  if (!run.run) return <Loading label="Running query" />;
  return (
    <Panel
      sql={run.run.result.sql}
      className={cn('transition-opacity', run.running && 'opacity-60')}
    >
      <p className="m-0 mb-5 flex items-start gap-2 text-[13.5px] text-muted-foreground">
        <Bot className="mt-0.5 size-[15px] flex-none text-primary" />
        <span>{run.run.result.summary}</span>
      </p>
      <ResultView kind={kind} run={run.run} view={view} />
    </Panel>
  );
}

function editorTitle(options: EditorOptions): string {
  if (options.mode === 'new') return `New ${KIND_LABEL[options.kind].toLowerCase()} analysis`;
  if (options.mode === 'saved') return options.name ?? 'Analysis';
  return `${KIND_LABEL[options.kind]} query`;
}

/** New and ephemeral analyses keep their spec in the URL, so a reload or a shared link reopens them. */
function keepSpecInUrl({ mode, kind, route }: EditorOptions, spec: Spec): void {
  if (mode === 'saved') return;
  const params = new URLSearchParams(Object.fromEntries(route.params));
  params.set('spec', JSON.stringify(spec));
  history.replaceState(
    null,
    '',
    `#/${mode === 'new' ? `insights/new/${kind}` : `insights/${kind}`}?${params}`,
  );
}

function runStatus(run: ReturnType<typeof useRun>): string {
  if (run.running) return 'Running…';
  if (!run.run) return '';
  return `Updated ${run.run.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

function Editor(options: EditorOptions) {
  const { kind, mode, route } = options;
  const [spec] = useState(() => structuredClone(options.spec));
  const [edits, edit] = useReducer((n: number) => n + 1, 0);
  const [view, setView] = useState<View>((route.params.get('chart') as View | null) ?? 'line');
  const [saving, setSaving] = useState(false);
  const run = useRun(kind, spec, edits, () => keepSpecInUrl(options, spec));
  return (
    <>
      <PageHeader
        title={editorTitle(options)}
        description={mode === 'saved' ? options.description || KIND_BLURB[kind] : KIND_BLURB[kind]}
        actions={<EditorActions options={options} spec={spec} onSave={() => setSaving(true)} />}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
        <aside
          aria-label="Query"
          className="grid gap-3.5 rounded-xl border border-border bg-card p-3.5 shadow-xs lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-88px)] lg:overflow-y-auto"
        >
          {mode === 'saved' ? (
            <KindChip kind={kind} />
          ) : (
            <Segmented
              options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k], Icon: KIND_ICON[k] }))}
              value={kind}
              onChange={(next) =>
                go(mode === 'new' ? `insights/new/${next}` : `insights/${next}`, { spec: null })
              }
            />
          )}
          <QueryRail kind={kind} spec={spec} onEdit={edit} onRun={edit} />
          {mode === 'saved' ? (
            <a href={href('insights')} className="inline-flex items-center gap-1 text-[13px]">
              <ChevronLeft className="size-3.5" />
              Back to library
            </a>
          ) : null}
        </aside>
        <section className="min-w-0">
          <CanvasToolbar
            kind={kind}
            spec={spec}
            view={view}
            setView={setView}
            onEdit={edit}
            status={runStatus(run)}
          />
          <Output kind={kind} run={run} view={view} />
        </section>
      </div>
      {saving ? (
        <SaveDialog options={options} spec={spec} open={saving} onOpenChange={setSaving} />
      ) : null}
    </>
  );
}

// ── Library ─────────────────────────────────────────────

function NewMenu({ label = 'New analysis' }: { label?: string }) {
  const [copied, setCopied] = useState(false);
  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(INSIGHT_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast(
        'Could not copy. Use "Ask your agent to build analyses" on the Insights page.',
        'error',
      );
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button />}>
        <Plus />
        {label}
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        {KINDS.map((k) => {
          const Icon = KIND_ICON[k];
          return (
            <DropdownMenuItem
              key={k}
              className="items-start gap-3 py-2"
              onClick={() => go(`insights/new/${k}`, { spec: null })}
            >
              <Icon className="mt-0.5 size-[18px] text-primary" />
              <span className="grid gap-0.5">
                <strong className="font-semibold">{KIND_LABEL[k]}</strong>
                <span className="text-xs text-muted-foreground">{KIND_BLURB[k]}</span>
              </span>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="items-start gap-3 py-2"
          closeOnClick={false}
          onClick={copyPrompt}
        >
          <Bot className="mt-0.5 size-[18px] text-primary" />
          <span className="grid gap-0.5">
            <strong className="font-semibold">
              {copied ? 'Prompt copied' : 'Ask your coding agent'}
            </strong>
            <span className="text-xs text-muted-foreground">
              Copy a prompt that has your agent read the product, then build and save the funnel,
              retention and trends it needs.
            </span>
          </span>
          <Copy className="mt-0.5 size-3.5" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PreviewNumber({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-xl font-bold tabular-nums">
      {value}
      <span className="text-xs font-normal text-muted-foreground"> {label}</span>
    </div>
  );
}

function PreviewBody({ kind, r }: { kind: Kind; r: Record<string, unknown> }) {
  if (kind === 'trends') {
    const s = (r as unknown as TrendsResult).series[0];
    if (!s) return <span className="text-xs text-muted-foreground">No data</span>;
    return (
      <>
        <PreviewNumber value={count(s.total)} label={s.label} />
        <Sparkline values={s.values} height={44} />
      </>
    );
  }
  if (kind === 'funnel') {
    const steps = (r as unknown as FunnelResult).steps;
    const first = steps[0]?.count ?? 0;
    const last = steps[steps.length - 1]?.count ?? 0;
    return (
      <>
        <PreviewNumber value={percent(first ? last / first : 0, 1)} label="converted" />
        <div className="flex h-11 items-end gap-1.5">
          {steps.map((st, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: one bar per step
              key={i}
              className="flex-1 rounded-t-[4px] rounded-b-[2px] bg-foreground/70"
              style={{ height: `${first ? Math.max(4, (st.count / first) * 100) : 4}%` }}
            />
          ))}
        </div>
      </>
    );
  }
  const rr = r as unknown as RetentionResult;
  const last = lastReached(rr.cohorts as CohortView[], rr.average.length, rr.period);
  return (
    <>
      <PreviewNumber
        value={last >= 1 ? percent(rr.average[1] ?? 0, 0) : '–'}
        label={`back after 1 ${rr.period}`}
      />
      {last >= 1 ? (
        <Sparkline values={rr.average.slice(0, last + 1)} height={44} />
      ) : (
        <div className="h-11" />
      )}
    </>
  );
}

/** A small live preview for a library card. */
function CardPreview({ insight }: { insight: SavedInsight }) {
  const sc = scope();
  const { data, error } = usePost<Record<string, unknown>>('/api/query', {
    kind: insight.kind,
    ...insight.spec,
    from: (insight.spec.from as string) ?? sc.from,
    to: (insight.spec.to as string) ?? sc.to,
    project: sc.project,
  });
  if (error) return <span className="text-xs text-muted-foreground">Could not load a preview</span>;
  if (!data) return <div className="h-[72px] animate-pulse rounded-md bg-muted" />;
  return (
    <div className="grid gap-1.5">
      <PreviewBody kind={insight.kind} r={data} />
    </div>
  );
}

function InsightCard({ insight }: { insight: SavedInsight }) {
  return (
    <a
      href={href(`insights/${insight.key}`)}
      className="grid grid-rows-[auto_auto_1fr_auto] gap-1.5 rounded-xl border border-border bg-card px-[18px] py-4 text-foreground no-underline shadow-xs transition-colors hover:border-primary/40 hover:no-underline"
    >
      <div className="flex items-center justify-between gap-2">
        <KindChip kind={insight.kind} />
        <span className="text-xs text-muted-foreground">
          {insight.updatedAt ? `Updated ${ago(insight.updatedAt)}` : ''}
        </span>
      </div>
      <h2 className="m-0 mt-1 text-[15px] font-semibold">{insight.name}</h2>
      <p className="m-0 line-clamp-2 text-[13px] text-muted-foreground">
        {insight.description || 'No description'}
      </p>
      <CardPreview insight={insight} />
    </a>
  );
}

function LibraryGrid({ kind, query }: { kind: Kind | null; query: string }) {
  const { data, error } = useApi<{ insights: SavedInsight[] }>('/api/insights', {
    project: scope().project,
  });
  if (error) return <ErrorState error={error} />;
  if (!data) return <Loading label="Loading analyses" />;
  if (!data.insights.length)
    return (
      <Empty
        Icon={Sparkles}
        title="No saved analyses yet"
        message="Build a trends, funnel or retention chart, then save it here so you and your agents can reopen it."
        action={<NewMenu label="Create your first analysis" />}
      />
    );
  const q = query.trim().toLowerCase();
  const shown = data.insights.filter(
    (i) =>
      (!kind || i.kind === kind) && (!q || `${i.name} ${i.description}`.toLowerCase().includes(q)),
  );
  if (!shown.length)
    return (
      <Empty
        Icon={Search}
        message={q ? `Nothing matches “${query}”.` : 'No saved analyses of this type yet.'}
      />
    );
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
      {shown.map((insight) => (
        <InsightCard key={insight.key} insight={insight} />
      ))}
    </div>
  );
}

function Library({ route }: { route: Route }) {
  const kind = (route.params.get('kind') as Kind | null) ?? null;
  const [query, setQuery] = useState('');
  return (
    <>
      <PageHeader
        title="Insights"
        description="Saved analyses you and your agents can reopen. New projects start with DAU, WAU, retention and a few other defaults."
        actions={
          <>
            <CopyButton text={INSIGHT_PROMPT} label="Ask your agent to build analyses" Icon={Bot} />
            <NewMenu />
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-64">
          <Search className="absolute top-1/2 left-2.5 size-[15px] -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search analyses"
            aria-label="Search analyses"
            className="pl-8"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Segmented
          options={[
            { value: 'all', label: 'All' },
            ...KINDS.map((k) => ({ value: k as string, label: KIND_LABEL[k], Icon: KIND_ICON[k] })),
          ]}
          value={kind ?? 'all'}
          onChange={(v) => go('insights', { kind: v === 'all' ? null : v })}
        />
      </div>
      <LibraryGrid kind={kind} query={query} />
    </>
  );
}

// ── Routes ──────────────────────────────────────────────

function parseSpec(route: Route, kind: Kind): Spec {
  try {
    const raw = route.params.get('spec');
    return raw ? (JSON.parse(raw) as Spec) : structuredClone(DEFAULTS[kind]);
  } catch {
    return structuredClone(DEFAULTS[kind]);
  }
}

function SavedEditor({ insightKey, route }: { insightKey: string; route: Route }) {
  const { data, error } = useApi<SavedInsight>(`/api/insights/${encodeURIComponent(insightKey)}`, {
    project: scope().project,
  });
  if (error) return <ErrorState error={error} />;
  if (!data) return <Loading label="Loading analysis" />;
  return (
    <Editor
      mode="saved"
      kind={data.kind}
      insightKey={data.key}
      name={data.name}
      description={data.description}
      spec={data.spec}
      route={route}
    />
  );
}

export function InsightsPage({ route }: { route: Route }): ReactNode {
  const head = route.rest[0];
  if (!head) return <Library route={route} />;
  if (head === 'new') {
    const kind = (KINDS.includes(route.rest[1] as Kind) ? route.rest[1] : 'trends') as Kind;
    return <Editor key={kind} mode="new" kind={kind} spec={parseSpec(route, kind)} route={route} />;
  }
  if (KINDS.includes(head as Kind)) {
    const kind = head as Kind;
    return (
      <Editor key={kind} mode="ephemeral" kind={kind} spec={parseSpec(route, kind)} route={route} />
    );
  }
  return <SavedEditor key={head} insightKey={head} route={route} />;
}
