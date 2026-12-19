/**
 * Usage & cost: what this Anately deployment adds to the Cloudflare bill,
 * projected to a month from the last 7 days, and how to cut it.
 * Data: `GET /api/usage` (also the `usage_and_cost` MCP tool).
 */

import { Check, Database, Layers, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { CopyButton, ErrorState, Kpis, Loading, PageHeader, Panel } from '../components/blocks.tsx';
import { count, percent } from '../format.ts';

interface Line {
  resource: string;
  unit: string;
  monthly: number;
  included: number;
  share: number;
  overageUsd: number;
  basis: string;
}

interface Usage {
  store: string;
  window: { days: number };
  monthly: {
    events: number;
    pageviews: number;
    sessions: number;
    replaySessions: number;
    requests: number;
    rowsWritten: number;
    replayGb: number;
  };
  lines: Line[];
  overageUsd: number;
  reads: { perReportLoad: number; loadsIncluded: number };
  projects: {
    project: string;
    monthlyEvents: number;
    share: number;
    replaySessions: number;
    replayBytes: number;
  }[];
  recommendations: { id: string; title: string; detail: string; impact: string; prompt: string }[];
  prices: { checked: string; plan: { name: string; monthly: number } };
  summary: string;
}

const money = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`);
const gb = (n: number) => (n > 0 && n < 0.01 ? '<0.01' : n.toFixed(2));
const amount = (l: Line) => (l.unit === 'GB' ? `${gb(l.monthly)} GB` : count(l.monthly));
const allowance = (l: Line) => (l.unit === 'GB' ? `${l.included} GB` : count(l.included));

function ShareMeter({ share }: { share: number }) {
  const pct = Math.min(100, share * 100);
  const fill = share >= 1 ? 'bg-bad' : share > 0.6 ? 'bg-warn' : 'bg-primary';
  return (
    <span
      className="flex items-center gap-2.5"
      title={`${percent(share, 1)} of the included allowance`}
    >
      <span className="h-1.5 w-28 overflow-hidden rounded-full bg-muted">
        <span
          className={cn('block h-full rounded-full', fill)}
          style={{ width: `${Math.max(pct, share > 0 ? 1 : 0)}%` }}
        />
      </span>
      <span className="text-xs tabular-nums">
        {share < 0.001 && share > 0 ? '<0.1%' : percent(share, share < 0.1 ? 1 : 0)}
      </span>
    </span>
  );
}

function Recommendations({ recs }: { recs: Usage['recommendations'] }) {
  if (!recs.length)
    return (
      <div className="flex gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Check className="size-[18px]" />
        </span>
        <div>
          <strong>Nothing to change</strong>
          <p className="m-0 mt-1 text-muted-foreground">
            Usage is comfortably within the allowances. As traffic grows, the usual levers are
            recording fewer replays (sample 10% plus every session with an error), expiring old
            events, and moving events to the lake store. This page suggests them when they start to
            matter.
          </p>
        </div>
      </div>
    );
  return (
    <div className="grid gap-3">
      {recs.map((r) => (
        <article key={r.id} className="grid gap-2 rounded-lg border border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{r.title}</strong>
            <Badge className="bg-good/10 text-good">{r.impact}</Badge>
          </div>
          <p className="m-0 text-muted-foreground">{r.detail}</p>
          <div className="flex items-start gap-2 rounded-md bg-muted p-2.5">
            <code className="flex-1 text-xs whitespace-pre-wrap">{r.prompt}</code>
            <CopyButton text={r.prompt} label="Copy prompt" />
          </div>
        </article>
      ))}
    </div>
  );
}

const TH = ({ children, num }: { children: string; num?: boolean }) => (
  <TableHead className={num ? 'text-right' : undefined}>{children}</TableHead>
);

function UsageLines({ u }: { u: Usage }) {
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TH>Resource</TH>
            <TH num>Per month</TH>
            <TH num>Included</TH>
            <TH>Share of allowance</TH>
            <TH num>Est. cost</TH>
          </TableRow>
        </TableHeader>
        <TableBody>
          {u.lines.map((l) => (
            <TableRow key={l.resource}>
              <TableCell title={l.basis} className="whitespace-normal">
                <div>{l.resource}</div>
                <div className="text-xs text-muted-foreground">{l.basis}</div>
              </TableCell>
              <TableCell className="text-right tabular-nums">{amount(l)}</TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {allowance(l)}
              </TableCell>
              <TableCell>
                <ShareMeter share={l.share} />
              </TableCell>
              <TableCell
                className={cn(
                  'text-right tabular-nums',
                  !(l.overageUsd > 0) && 'text-muted-foreground',
                )}
              >
                {l.overageUsd > 0 ? money(l.overageUsd) : '$0.00'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="m-0 mt-3 text-xs text-muted-foreground">
        Queries: each Reports load reads about {count(u.reads.perReportLoad)} rows; the 25B rows
        read included each month cover{' '}
        {u.reads.loadsIncluded > 1e6 ? 'over a million' : count(u.reads.loadsIncluded)} loads.
      </p>
    </>
  );
}

function ByProject({ projects }: { projects: Usage['projects'] }) {
  return (
    <Panel title="By project" Icon={Layers}>
      <Table>
        <TableHeader>
          <TableRow>
            <TH>Project</TH>
            <TH num>Events / month</TH>
            <TH num>Share</TH>
            <TH num>Recordings (7 days)</TH>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((p) => (
            <TableRow key={p.project}>
              <TableCell>{p.project}</TableCell>
              <TableCell className="text-right tabular-nums">{count(p.monthlyEvents)}</TableCell>
              <TableCell className="text-right tabular-nums">{percent(p.share, 0)}</TableCell>
              <TableCell className="text-right tabular-nums">{count(p.replaySessions)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}

const PRICING = [
  ['Workers', 'https://developers.cloudflare.com/workers/platform/pricing/'],
  ['D1', 'https://developers.cloudflare.com/d1/platform/pricing/'],
  ['R2', 'https://developers.cloudflare.com/r2/pricing/'],
] as const;

function Report({ u }: { u: Usage }) {
  const plan = u.prices.plan;
  const over = u.overageUsd > 0;
  return (
    <>
      <Kpis
        tiles={[
          {
            label: 'Projected cost / month',
            value: over ? money(u.overageUsd) : '$0.00',
            sub: over
              ? `beyond the ${plan.name} allowances`
              : `within the ${plan.name} allowances ($${plan.monthly}/month plan)`,
            tone: over ? 'warn' : 'good',
          },
          {
            label: 'Events / month',
            value: count(u.monthly.events),
            sub: `${count(u.monthly.pageviews)} pageviews`,
          },
          {
            label: 'Worker requests / month',
            value: count(u.monthly.requests),
            sub: `${percent(u.monthly.requests / 10e6, 1)} of 10M included`,
          },
          {
            label: 'Replays',
            value: `${gb(u.monthly.replayGb)} GB`,
            sub: `${count(u.monthly.replaySessions)} recordings a month`,
          },
        ]}
      />
      <Panel
        title="Recommendations"
        subtitle="Each comes with a prompt for your coding agent"
        Icon={Zap}
      >
        <Recommendations recs={u.recommendations} />
      </Panel>
      <Panel
        title="Projected monthly usage"
        subtitle={`Events are stored in ${u.store === 'lake' ? 'the lake (Iceberg on R2)' : 'D1'}`}
        Icon={Database}
      >
        <UsageLines u={u} />
      </Panel>
      {u.projects.length > 1 ? <ByProject projects={u.projects} /> : null}
      <p className="m-0 text-xs text-muted-foreground">
        Estimates, not your bill: Anately can't see Cloudflare billing, so this is inferred from
        what it stored in the last {u.window.days} days. Allowances on {plan.name} are shared with
        your other Workers, so costs here assume Anately is the only thing using them. Prices
        checked {u.prices.checked}:{' '}
        {PRICING.map(([name, url], i) => (
          <span key={name}>
            {i ? ', ' : ''}
            <a href={url} target="_blank" rel="noreferrer">
              {name}
            </a>
          </span>
        ))}
        .
      </p>
    </>
  );
}

export function UsagePage() {
  const { data, error } = useApi<Usage>('/api/usage');
  return (
    <>
      <PageHeader
        title="Usage & cost"
        description="What Anately adds to your Cloudflare bill, projected to a month from the last 7 days, and how to keep it low."
      />
      {error ? (
        <ErrorState error={error} />
      ) : data ? (
        <Report u={data} />
      ) : (
        <Loading label="Estimating usage" />
      )}
    </>
  );
}
