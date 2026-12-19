/**
 * All sites: every project side by side, so a deployment that tracks several
 * sites shows which are gaining or losing traffic, and which stopped sending
 * pageviews. Reached from the project switcher; only offered with 2+ projects.
 * Data: `GET /api/sites` (also the `compare_sites` MCP tool).
 */

import { ChartColumn, TrendingUp } from 'lucide-react';
import type { MouseEvent } from 'react';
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
import {
  Delta,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  Panel,
  Segmented,
} from '../components/blocks.tsx';
import { Sparkline } from '../components/charts.tsx';
import { ago, count } from '../format.ts';
import { go, href, prefs, type Route, scope } from '../state.ts';

type Trend = 'up' | 'down' | 'steady' | 'quiet' | 'new' | 'stopped' | 'none';

interface Site {
  project: string;
  visitors: number;
  pageviews: number;
  previous: { visitors: number; pageviews: number };
  change: number | null;
  trend: Trend;
  series: number[];
  lastPageview: string | null;
}

interface Sites {
  sites: Site[];
  buckets: number[];
  sql: string[];
}

type Sort = 'traffic' | 'change';

const TREND: Record<Trend, { label: string; tone: string; title: string }> = {
  up: {
    label: 'Gaining',
    tone: 'text-good',
    title: 'Visitors up 20% or more vs the previous period',
  },
  down: {
    label: 'Losing',
    tone: 'text-bad',
    title: 'Visitors down 20% or more vs the previous period',
  },
  steady: { label: 'Steady', tone: '', title: 'Within 20% of the previous period' },
  quiet: {
    label: 'Low traffic',
    tone: 'text-muted-foreground',
    title: 'Too few visitors to call a trend',
  },
  new: {
    label: 'New',
    tone: 'text-good',
    title: 'Pageviews this period, none in the previous one',
  },
  stopped: {
    label: 'Stopped',
    tone: 'text-warn',
    title: 'Pageviews in the previous period, none in this one. Check the tracking tag.',
  },
  none: { label: 'No data', tone: 'text-muted-foreground', title: 'No pageviews in either period' },
};

/** Losing and stopped first, then gaining, then the rest; biggest moves first within each. */
const ATTENTION: Record<Trend, number> = {
  stopped: 0,
  down: 1,
  up: 2,
  new: 3,
  steady: 4,
  quiet: 5,
  none: 6,
};

function sorted(sites: Site[], sort: Sort): Site[] {
  if (sort === 'traffic')
    return [...sites].sort((a, b) => b.visitors - a.visitors || a.project.localeCompare(b.project));
  return [...sites].sort(
    (a, b) =>
      ATTENTION[a.trend] - ATTENTION[b.trend] ||
      Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) ||
      b.visitors - a.visitors,
  );
}

function TrendBadge({ trend, children }: { trend: Trend; children?: string }) {
  const t = TREND[trend];
  return (
    <Badge variant="outline" className={t.tone} title={t.title}>
      {children ?? t.label}
    </Badge>
  );
}

/** A plain click also remembers the site; modified clicks open a new tab as usual. */
function openSite(e: MouseEvent, project: string): void {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  prefs.project = project;
  go('reports', { project });
}

function SiteRow({ s }: { s: Site }) {
  return (
    <TableRow>
      <TableCell>
        <a
          href={href('reports', { project: s.project })}
          onClick={(e) => openSite(e, s.project)}
          className="flex items-center gap-2.5 font-semibold text-foreground no-underline hover:text-primary hover:no-underline"
        >
          <span
            aria-hidden="true"
            className="grid size-6 place-items-center rounded-md bg-primary/10 text-xs font-bold text-primary"
          >
            {s.project[0]!.toUpperCase()}
          </span>
          {s.project}
        </a>
      </TableCell>
      <TableCell>
        <TrendBadge trend={s.trend} />
      </TableCell>
      <TableCell className="w-40">
        <Sparkline values={s.series} height={28} />
      </TableCell>
      <TableCell className="text-right tabular-nums">{count(s.visitors)}</TableCell>
      <TableCell>
        <Delta now={s.visitors} before={s.previous.visitors} />
      </TableCell>
      <TableCell className="text-right tabular-nums">{count(s.pageviews)}</TableCell>
      <TableCell>
        <Delta now={s.pageviews} before={s.previous.pageviews} />
      </TableCell>
      <TableCell className="text-muted-foreground" title={s.lastPageview ?? undefined}>
        {s.lastPageview ? ago(s.lastPageview) : 'never'}
      </TableCell>
    </TableRow>
  );
}

const HEADERS = [
  'Site',
  'Trend',
  'Visitors over time',
  'Visitors',
  '',
  'Pageviews',
  '',
  'Last pageview',
];

function SitesTable({ r, sort }: { r: Sites; sort: Sort }) {
  const counts = (t: Trend) => r.sites.filter((s) => s.trend === t).length;
  const chips = (['up', 'down', 'stopped', 'new'] as Trend[]).filter((t) => counts(t) > 0);
  return (
    <Panel sql={r.sql}>
      <p className="m-0 mb-3 flex flex-wrap items-center gap-2">
        {chips.map((t) => (
          <TrendBadge
            key={t}
            trend={t}
          >{`${counts(t)} ${TREND[t].label.toLowerCase()}`}</TrendBadge>
        ))}
        <span className="text-muted-foreground">
          {count(r.sites.reduce((n, s) => n + s.visitors, 0))} visitors across {r.sites.length}{' '}
          sites
        </span>
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            {HEADERS.map((h, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: two headers are blank
              <TableHead key={i} className={cn((i === 3 || i === 5) && 'text-right')}>
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted(r.sites, sort).map((s) => (
            <SiteRow key={s.project} s={s} />
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}

export function SitesPage({ route }: { route: Route }) {
  const { from, to } = scope();
  const sort: Sort = route.params.get('sort') === 'change' ? 'change' : 'traffic';
  const { data, error } = useApi<Sites>('/api/sites', { from, to });
  return (
    <>
      <PageHeader
        title="All sites"
        description="Visitors per site vs the previous period of the same length. Pick a site to open its reports."
        actions={
          <Segmented
            options={[
              { value: 'traffic', label: 'Most traffic', Icon: ChartColumn },
              { value: 'change', label: 'Needs attention', Icon: TrendingUp },
            ]}
            value={sort}
            onChange={(next) =>
              go('sites', { sort: next === 'traffic' ? null : next, project: null })
            }
          />
        }
      />
      {error ? (
        <ErrorState error={error} />
      ) : !data ? (
        <Loading label="Loading sites" />
      ) : data.sites.length ? (
        <SitesTable r={data} sort={sort} />
      ) : (
        <Empty message="No projects yet." />
      )}
    </>
  );
}
