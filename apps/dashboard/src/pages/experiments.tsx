/**
 * Experiments: list, create, and the results readout.
 */

import type { ExperimentResult } from '@anately/core/insights/experiment';
import { Bot, CircleAlert, FlaskConical, Plus } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { api } from '../api.ts';
import {
  CopyButton,
  Empty,
  ErrorState,
  Field,
  Loading,
  Meter,
  PageHeader,
  Panel,
  Stat,
} from '../components/blocks.tsx';
import { toast } from '../components/ui.ts';
import { count, dateTime, percent } from '../format.ts';
import { go, href, type Route, scope } from '../state.ts';

interface Experiment {
  key: string;
  flag: string;
  status: 'draft' | 'running' | 'stopped' | 'shipped';
  goal: { event: string; value?: string };
  hypothesis: string;
  startedAt: number | null;
  shippedVariant: string | null;
  createdAt: number;
}

type Variant = ExperimentResult['variants'][number];

const STATUS: Record<Experiment['status'], { label: string; dot: string }> = {
  draft: { label: 'Draft', dot: 'bg-smoke' },
  running: { label: 'Running', dot: 'bg-good' },
  stopped: { label: 'Stopped', dot: 'bg-warn' },
  shipped: { label: 'Shipped', dot: 'bg-cobalt' },
};

const SERIES = ['bg-smoke', 'bg-cobalt', 'bg-amber', 'bg-ruby'];

function StatusBadge({ status }: { status: Experiment['status'] }) {
  return (
    <Badge variant="outline" className="gap-1.5">
      <span className={cn('size-1.5 rounded-full', STATUS[status].dot)} />
      {STATUS[status].label}
    </Badge>
  );
}

const signed = (v: number, digits = 1) => `${v >= 0 ? '+' : ''}${percent(v, digits)}`;
const liftColor = (v: number) => (v >= 0 ? 'text-good' : 'text-bad');

/** The variant most likely to beat control, if any has a comparison yet. */
function bestVariant(r: ExperimentResult): Variant | undefined {
  return r.variants
    .filter((v) => v.vsControl)
    .sort(
      (a, b) => b.vsControl!.probabilityToBeatControl - a.vsControl!.probabilityToBeatControl,
    )[0];
}

const newButton = (
  <Button render={<a href={href('experiments/new')} />} nativeButton={false}>
    <Plus />
    New experiment
  </Button>
);

function NewExperiment() {
  const [key, setKey] = useState('');
  const [goal, setGoal] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [error, setError] = useState<unknown>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/experiments', {
        project: scope().project,
        key,
        goal: { event: goal },
        hypothesis: hypothesis || undefined,
      });
      toast('Experiment created');
      go(`experiments/${encodeURIComponent(key)}`);
    } catch (err) {
      setError(err);
    }
  };
  return (
    <>
      <PageHeader
        title="New experiment"
        description="Anately creates a 50/50 control/test flag with the same key and measures your goal event."
      />
      <Panel title="Experiment" Icon={FlaskConical}>
        <form className="grid max-w-2xl gap-4" onSubmit={submit}>
          <Field label="Key (also the flag key)">
            <Input
              required
              placeholder="pricing-page-v2"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </Field>
          <Field label="Goal event">
            <Input
              required
              placeholder="signup_completed"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
          </Field>
          <Field label="Hypothesis">
            <Input
              placeholder="Showing annual pricing first increases signups"
              value={hypothesis}
              onChange={(e) => setHypothesis(e.target.value)}
            />
          </Field>
          {error ? <ErrorState error={error} /> : null}
          <div>
            <Button type="submit">Create experiment</Button>
          </div>
        </form>
      </Panel>
    </>
  );
}

/** Where the lift interval sits on a symmetric axis around 0. */
function LiftBar({
  low,
  high,
  expected,
  span,
}: {
  low: number;
  high: number;
  expected: number;
  span: number;
}) {
  const pos = (v: number) => 50 + (Math.max(-span, Math.min(span, v)) / span) * 50;
  const color = low > 0 ? 'bg-good' : high < 0 ? 'bg-bad' : 'bg-smoke';
  return (
    <div
      className="relative my-2 h-2 rounded-full bg-muted"
      title={`Lift ${percent(expected, 1)} (95% interval ${percent(low, 1)} to ${percent(high, 1)})`}
    >
      <span className="absolute inset-y-[-3px] left-1/2 w-px bg-input" />
      <span
        className={cn('absolute inset-y-0 rounded-full opacity-40', color)}
        style={{ left: `${pos(low)}%`, right: `${100 - pos(high)}%` }}
      />
      <span
        className={cn(
          'absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card',
          color,
        )}
        style={{ left: `${pos(expected)}%` }}
      />
    </div>
  );
}

function VariantCard({
  v,
  i,
  winner,
  span,
}: {
  v: Variant;
  i: number;
  winner: string | null;
  span: number;
}) {
  return (
    <div
      className={cn(
        'grid gap-1.5 rounded-xl border border-border p-4',
        winner === v.variant && 'border-good/50 bg-good/5',
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            'grid size-5 place-items-center rounded text-[11px] font-bold text-white',
            SERIES[i % 4],
          )}
        >
          {String.fromCharCode(65 + i)}
        </span>
        <strong>{v.variant}</strong>
        {i === 0 ? <Badge variant="secondary">Control</Badge> : null}
        {winner === v.variant ? <Badge className="bg-good text-white">Winner</Badge> : null}
      </div>
      <div className="text-2xl font-bold tabular-nums">
        {percent(v.conversionRate, 1)}
        <span className="text-xs font-normal text-muted-foreground"> conversion</span>
      </div>
      <Meter value={v.conversionRate} />
      <div className="text-xs text-muted-foreground">
        {count(v.conversions)} of {count(v.exposures)} · 95% interval {percent(v.rateInterval[0])}–
        {percent(v.rateInterval[1])}
      </div>
      {v.vsControl ? (
        <div className="mt-2 border-t border-border pt-2">
          <div className="flex justify-between text-[13px]">
            <span>Lift vs control</span>
            <strong className={liftColor(v.vsControl.expectedLift)}>
              {signed(v.vsControl.expectedLift)}
            </strong>
          </div>
          <LiftBar
            low={v.vsControl.liftInterval[0]}
            high={v.vsControl.liftInterval[1]}
            expected={v.vsControl.expectedLift}
            span={span}
          />
          <div className="text-xs text-muted-foreground">
            {percent(v.vsControl.probabilityToBeatControl, 0)} chance to beat control
          </div>
        </div>
      ) : (
        <div className="mt-2 border-t border-border pt-2 text-xs text-muted-foreground">
          {i === 0
            ? 'Every other variant is compared with this one.'
            : 'Not enough data to compare yet.'}
        </div>
      )}
    </div>
  );
}

function ResultStats({ r }: { r: ExperimentResult }) {
  const exposures = r.variants.reduce((n, v) => n + v.exposures, 0);
  const conversions = r.variants.reduce((n, v) => n + v.conversions, 0);
  const best = bestVariant(r);
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-4 border-b border-border pb-4">
      <Stat label="Exposed" value={count(exposures)} hint={`${r.variants.length} variants`} />
      <Stat
        label="Converted"
        value={count(conversions)}
        hint={exposures ? `${percent(conversions / exposures, 1)} overall` : undefined}
      />
      {best?.vsControl ? (
        <Stat
          label={`Chance ${best.variant} beats control`}
          value={percent(best.vsControl.probabilityToBeatControl, 0)}
          hint={
            r.winner ? (
              <span className="text-good">Winner: {r.winner}</span>
            ) : (
              'Needs 95% to call it'
            )
          }
        />
      ) : null}
      {r.estimatedDaysToSignificance !== null && !r.winner ? (
        <Stat
          label="Time to a result"
          value={`~${Math.ceil(r.estimatedDaysToSignificance)} days`}
          hint="to detect a 10% lift"
        />
      ) : null}
    </div>
  );
}

function ResultTable({ r }: { r: ExperimentResult }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {[
            'Variant',
            'Exposed',
            'Converted',
            'Rate',
            '95% interval',
            'Chance to beat control',
            'Lift (95% interval)',
          ].map((h, i) => (
            <TableHead key={h} className={i >= 1 && i <= 3 ? 'text-right' : undefined}>
              {h}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {r.variants.map((v) => (
          <TableRow key={v.variant}>
            <TableCell className="font-semibold">{v.variant}</TableCell>
            <TableCell className="text-right tabular-nums">{count(v.exposures)}</TableCell>
            <TableCell className="text-right tabular-nums">{count(v.conversions)}</TableCell>
            <TableCell className="text-right tabular-nums">{percent(v.conversionRate)}</TableCell>
            <TableCell>
              {percent(v.rateInterval[0])} to {percent(v.rateInterval[1])}
            </TableCell>
            <TableCell>
              {v.vsControl ? (
                <span className={cn(v.vsControl.probabilityToBeatControl >= 0.95 && 'text-good')}>
                  {percent(v.vsControl.probabilityToBeatControl, 0)}
                </span>
              ) : (
                'control'
              )}
            </TableCell>
            <TableCell>
              {v.vsControl
                ? `${percent(v.vsControl.expectedLift, 0)} (${percent(v.vsControl.liftInterval[0], 0)} to ${percent(v.vsControl.liftInterval[1], 0)})`
                : ''}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Results({ r }: { r: ExperimentResult }) {
  const span = Math.max(
    0.1,
    ...r.variants.flatMap((v) =>
      v.vsControl ? v.vsControl.liftInterval.map((x) => Math.abs(x)) : [],
    ),
  );
  return (
    <div className="grid gap-5">
      <ResultStats r={r} />
      {r.srm.mismatch ? (
        <ErrorState
          error={`Sample ratio mismatch (p = ${r.srm.pValue.toExponential(1)}). Exposure tracking or assignment is broken; don't trust these numbers yet.`}
        />
      ) : null}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
        {r.variants.map((v, i) => (
          <VariantCard key={v.variant} v={v} i={i} winner={r.winner} span={span} />
        ))}
      </div>
      <p className="m-0 flex gap-2 rounded-lg bg-secondary px-3 py-2.5 text-secondary-foreground">
        <Bot className="mt-0.5 size-4 shrink-0" />
        <span>{r.summary}</span>
      </p>
      <ResultTable r={r} />
      {r.excludedMultipleVariants ? (
        <p className="m-0 text-muted-foreground">
          {count(r.excludedMultipleVariants)} people saw more than one variant and are excluded.
        </p>
      ) : null}
    </div>
  );
}

const ACTION_TOAST = { start: 'Experiment started', stop: 'Experiment stopped' };

function ExperimentDetail({ experimentKey }: { experimentKey: string }) {
  const project = scope().project;
  const path = `/api/experiments/${encodeURIComponent(experimentKey)}`;
  const { data, error, reload } = useApi<{ experiment: Experiment; results: ExperimentResult }>(
    path,
    {
      project,
    },
  );
  if (error) return <ErrorState error={error} />;
  if (!data) return <Loading label="Loading experiment" />;
  const e = data.experiment;
  const act = async (action: 'start' | 'stop' | 'ship', variant?: string) => {
    try {
      await api.post(`${path}/${action}`, { project, variant });
      toast(action === 'ship' ? `Shipped ${variant}` : ACTION_TOAST[action]);
      reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  };
  const canStart = e.status === 'draft' || e.status === 'stopped';
  return (
    <>
      <PageHeader
        title={e.key}
        description={e.hypothesis || `Goal: ${e.goal.event}`}
        actions={
          <CopyButton
            text={`if (anately.flag('${e.flag}') === 'test') {\n  // show the new variant\n}`}
            label="Copy code"
          />
        }
      />
      <p className="-mt-3 mb-4 text-muted-foreground">
        <span className="mr-1.5 align-middle">
          <StatusBadge status={e.status} />
        </span>
        Flag <a href={href(`flags/${encodeURIComponent(e.flag)}`)}>{e.flag}</a>, goal {e.goal.event}
        {e.startedAt ? `, started ${dateTime(e.startedAt)}` : ''}
        {e.shippedVariant ? `, shipped ${e.shippedVariant}` : ''}.
      </p>
      <div className="mb-4 flex flex-wrap gap-2">
        {canStart ? (
          <Button onClick={() => act('start')}>
            {e.status === 'draft' ? 'Start experiment' : 'Restart'}
          </Button>
        ) : null}
        {e.status === 'running' ? (
          <Button variant="outline" onClick={() => act('stop')}>
            Stop
          </Button>
        ) : null}
        {e.status !== 'shipped'
          ? data.results.variants.map((v) => (
              <Button key={v.variant} variant="outline" onClick={() => act('ship', v.variant)}>
                Ship {v.variant}
              </Button>
            ))
          : null}
      </div>
      <Panel title="Results" Icon={FlaskConical} sql={data.results.sql}>
        <Results r={data.results} />
      </Panel>
    </>
  );
}

/** One list row's readout, loaded separately so the list shows straight away. */
function RowPreview({ experimentKey }: { experimentKey: string }) {
  const { data, error } = useApi<{ results: ExperimentResult }>(
    `/api/experiments/${encodeURIComponent(experimentKey)}`,
    { project: scope().project },
  );
  if (error) return <span className="text-xs text-muted-foreground">Results unavailable</span>;
  if (!data) return <span className="h-3 w-3/5 animate-pulse rounded bg-muted" />;
  const r = data.results;
  const best = bestVariant(r);
  const bits: ReactNode[] = [
    <span key="exposed">
      <strong>{count(r.variants.reduce((n, v) => n + v.exposures, 0))}</strong> exposed
    </span>,
  ];
  if (best?.vsControl)
    bits.push(
      <span key="lift">
        <strong className={liftColor(best.vsControl.expectedLift)}>
          {signed(best.vsControl.expectedLift)}
        </strong>{' '}
        lift for {best.variant}
      </span>,
      <span key="chance" className="flex items-center gap-2">
        <Meter value={best.vsControl.probabilityToBeatControl} className="w-16" />
        {percent(best.vsControl.probabilityToBeatControl, 0)} to beat control
      </span>,
    );
  if (r.winner)
    bits.push(
      <Badge key="winner" className="bg-good text-white">
        Winner: {r.winner}
      </Badge>,
    );
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">{bits}</div>;
}

function ExperimentList() {
  const { data, error } = useApi<{ experiments: Experiment[] }>('/api/experiments', {
    project: scope().project,
  });
  let body: ReactNode;
  if (error) body = <ErrorState error={error} />;
  else if (!data) body = <Loading label="Loading experiments" />;
  else if (!data.experiments.length)
    body = (
      <Empty
        Icon={FlaskConical}
        title="No experiments yet"
        message="Create one here, or ask your agent to use create_experiment."
        action={newButton}
      />
    );
  else
    body = (
      <div className="grid gap-2.5">
        {data.experiments.map((e) => (
          <a
            key={e.key}
            href={href(`experiments/${encodeURIComponent(e.key)}`)}
            className="grid items-center gap-x-6 gap-y-2 rounded-xl border border-border bg-card px-[18px] py-3.5 text-foreground no-underline shadow-xs transition-colors hover:border-input hover:no-underline md:grid-cols-[minmax(0,1.4fr)_auto_minmax(0,1.6fr)_auto]"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <strong className="truncate">{e.key}</strong>
                <StatusBadge status={e.status} />
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {e.hypothesis || `Goal: ${e.goal.event}`}
              </div>
            </div>
            <div className="grid text-xs">
              <span className="text-muted-foreground">Goal</span>
              <Badge variant="secondary" className="font-mono">
                {e.goal.event}
              </Badge>
            </div>
            <RowPreview experimentKey={e.key} />
            <div className="text-xs text-muted-foreground">
              {e.startedAt ? `Started ${dateTime(e.startedAt)}` : 'Not started'}
            </div>
          </a>
        ))}
      </div>
    );
  return (
    <>
      <PageHeader
        title="Experiments"
        description="A/B tests on top of flags. Results update as exposures and conversions arrive."
        actions={newButton}
      />
      {body}
    </>
  );
}

export function ExperimentsPage({ route }: { route: Route }) {
  const target = route.rest[0];
  if (target === 'new') return <NewExperiment />;
  if (target) return <ExperimentDetail key={target} experimentKey={target} />;
  return <ExperimentList />;
}
