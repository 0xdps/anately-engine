/**
 * Reports: Web (default), Marketing, and Health, plus the drill-down for one segment.
 *
 * One `/api/query` kind=web fetch powers all three tabs; the tabs only change
 * which panels are shown. With "compare" on, a second fetch for the previous
 * period draws the dashed line on the main chart.
 */

import type { BreakdownRow, WebBreakdown, WebResult } from '@anately/core/insights/web';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  ChartColumn,
  CircleAlert,
  CirclePlay,
  Code,
  ExternalLink,
  FileText,
  Filter,
  Gauge,
  Globe,
  type LucideIcon,
  Megaphone,
  Monitor,
  Search,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { usePost } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { api } from '../api.ts';
import {
  CopyButton,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  Panel,
  Segmented,
} from '../components/blocks.tsx';
import { BarList, LineChart, Sparkline } from '../components/charts.tsx';
import { previousRange } from '../components/date-range.ts';
import {
  type AgentPrompt,
  HEALTH_PROMPTS,
  HOME_PROMPTS,
  MARKETING_PROMPTS,
  promptStrip,
} from '../components/prompts.ts';
import {
  fetchConversions,
  healthPanels,
  keyEventTiles,
  marketingPanels,
} from '../components/report-panels.ts';
import { apiFilters, filterChips } from '../filters.ts';
import {
  capitalize,
  change,
  count,
  countryFlag,
  countryName,
  decimal,
  duration,
  percent,
} from '../format.ts';
import { Legacy } from '../shell/legacy.tsx';
import { currentRoute, go, href, prefs, type Route, scope } from '../state.ts';

type Result = WebResult & { project: string };
type ReportTab = 'web' | 'marketing' | 'health';
type Metric = 'visitors' | 'pageviews';
type Filters = { property: string; value: string }[];
type BreakdownOption = { key: WebBreakdown; label: string };
type Headers = [string, string, string?];

/** The drill-down report for one value of a property, e.g. utm_source = google. */
export function segmentHref(property: string, value: string): string {
  return href('reports/segment', { p: property, v: value });
}

function metric(route: Route): Metric {
  return route.params.get('metric') === 'pageviews' ? 'pageviews' : 'visitors';
}

function setMetric(m: Metric): void {
  const route = currentRoute();
  go([route.page, ...route.rest].join('/'), {
    ...Object.fromEntries(route.params),
    metric: m === 'visitors' ? null : m,
  });
}

// ── KPIs ────────────────────────────────────────────────

interface KpiItem {
  key?: Metric;
  label: string;
  value: string;
  now: number;
  before?: number;
  lowerIsBetter?: boolean;
  spark?: number[];
}

function kpiItems(r: Result): KpiItem[] {
  const t = r.totals;
  const p = r.previous;
  return [
    {
      key: 'visitors',
      label: 'Visitors',
      value: count(t.visitors),
      now: t.visitors,
      before: p?.visitors,
      spark: r.timeseries.visitors,
    },
    {
      key: 'pageviews',
      label: 'Pageviews',
      value: count(t.pageviews),
      now: t.pageviews,
      before: p?.pageviews,
      spark: r.timeseries.pageviews,
    },
    { label: 'Sessions', value: count(t.sessions), now: t.sessions, before: p?.sessions },
    {
      label: 'Bounce rate',
      value: percent(t.bounceRate, 0),
      now: t.bounceRate,
      before: p?.bounceRate,
      lowerIsBetter: true,
    },
    {
      label: 'Session length',
      value: duration(t.avgSessionSeconds),
      now: t.avgSessionSeconds,
      before: p?.avgSessionSeconds,
    },
    {
      label: 'Views per session',
      value: decimal(t.viewsPerSession, 1),
      now: t.viewsPerSession,
      before: p?.viewsPerSession,
    },
  ];
}

/** Change against the previous period, green when it moved the good way. */
function KpiDelta({ item }: { item: KpiItem }) {
  const c = change(item.now, item.before);
  if (!c) return null;
  const good = c.direction !== 'flat' && (c.direction === 'up') !== Boolean(item.lowerIsBetter);
  const Arrow = c.direction === 'up' ? ArrowUp : c.direction === 'down' ? ArrowDown : null;
  return (
    <span
      title="vs previous period"
      className={cn(
        'inline-flex items-center gap-0.5 text-xs font-semibold',
        c.direction !== 'flat' && (good ? 'text-good' : 'text-bad'),
      )}
    >
      {Arrow ? <Arrow className="size-3" /> : null}
      {c.text.replace(/^[+−]/, '')}
    </span>
  );
}

function Kpi({ item, selected }: { item: KpiItem; selected: Metric }) {
  const key = item.key;
  const body = (
    <>
      <dt className="text-[12.5px] font-medium text-muted-foreground">{item.label}</dt>
      <dd className="m-0 flex flex-wrap items-baseline gap-x-2 text-[26px] leading-tight font-bold tracking-tight tabular-nums">
        {item.value}
        <KpiDelta item={item} />
      </dd>
      {item.spark && item.spark.length > 1 ? (
        <Sparkline values={item.spark} height={28} />
      ) : (
        <div className="h-7" />
      )}
    </>
  );
  const cell = 'grid content-start gap-1 border-border px-[18px] py-4 text-left';
  if (!key) return <div className={cell}>{body}</div>;
  const on = key === selected;
  return (
    // A tile, not a <button>: it holds a definition list.
    // biome-ignore lint/a11y/useSemanticElements: see above
    <div
      role="button"
      tabIndex={0}
      aria-pressed={on}
      title={`Chart ${item.label.toLowerCase()}`}
      className={cn(
        cell,
        'cursor-pointer outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
        on && 'shadow-[inset_0_-2px_0_var(--color-primary)]',
      )}
      onClick={() => setMetric(key)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        setMetric(key);
      }}
    >
      {body}
    </div>
  );
}

function TrafficKpis({ r, selected }: { r: Result; selected: Metric }) {
  return (
    <dl
      aria-label="Traffic"
      className="m-0 mb-4 grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card shadow-xs md:grid-cols-3 xl:grid-cols-6 [&>*]:border-t [&>*]:border-l [&>*]:-mt-px [&>*]:-ml-px"
    >
      {kpiItems(r).map((item) => (
        <Kpi key={item.label} item={item} selected={selected} />
      ))}
    </dl>
  );
}

/** Key event tiles, fetched separately so the main report never waits for them. */
function KeyEvents({ filters }: { filters: Filters }) {
  const [tiles, setTiles] = useState<HTMLElement | null>(null);
  const key = JSON.stringify(filters);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the filters
  useEffect(() => {
    let live = true;
    fetchConversions(filters).then(
      (c) => live && setTiles(keyEventTiles(c)),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [key]);
  return tiles ? <Legacy key={key} render={() => tiles} /> : null;
}

// ── Main chart ──────────────────────────────────────────

/** The previous period's series for the dashed comparison line, when compare is on. */
function usePrevious(r: Result, selected: Metric, filters: Filters): number[] | undefined {
  const [previous, setPrevious] = useState<Result>();
  const sc = scope();
  // Keyed on the relative range ("-30d"), not the resolved dates: those move with
  // the clock, so keying on them refetched on every render, forever.
  const key = prefs.compare ? JSON.stringify([sc, r.interval, filters]) : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the inputs
  useEffect(() => {
    const prev = key && previousRange(sc.from, sc.to);
    if (!prev) return;
    const body = {
      kind: 'web',
      project: sc.project,
      from: prev.from,
      to: prev.to,
      interval: r.interval,
      compare: false,
      filters,
    };
    let live = true;
    api.post<Result>('/api/query', body).then(
      (p) => live && setPrevious(p),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [key]);
  return key ? previous?.timeseries[selected] : undefined;
}

function MainChart({ r, selected, filters }: { r: Result; selected: Metric; filters: Filters }) {
  const previous = usePrevious(r, selected, filters);
  const label = selected === 'visitors' ? 'Visitors' : 'Pageviews';
  return (
    <Panel
      title={label}
      sql={[r.sql[0]!, r.sql[r.previous ? 2 : 1]!]}
      subtitle={`${count(r.totals[selected])} in this period${r.previous ? ` · ${count(r.previous[selected])} the period before` : ''}`}
      actions={
        <Segmented
          options={[
            { value: 'visitors', label: 'Visitors' },
            { value: 'pageviews', label: 'Pageviews' },
          ]}
          value={selected}
          onChange={setMetric}
        />
      }
    >
      <LineChart
        buckets={r.timeseries.buckets}
        series={[{ label, values: r.timeseries[selected], previous }]}
        interval={r.interval}
        height={280}
        type="area"
      />
    </Panel>
  );
}

// ── Breakdowns ──────────────────────────────────────────

/** Which filter property each breakdown row applies when clicked. */
const FILTER_FOR: Partial<Record<WebBreakdown, string>> = {
  pages: 'path',
  entry_pages: 'path',
  exit_pages: 'path',
  referrers: 'referrer_host',
  utm_source: 'utm_source',
  utm_medium: 'utm_medium',
  utm_campaign: 'utm_campaign',
  countries: 'country',
  devices: 'device',
  browsers: 'browser',
  os: 'os',
};

const DEVICE_ICON: Record<string, LucideIcon> = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
};

const decorIcon = (Icon: LucideIcon) => <Icon className="size-3.5 text-muted-foreground" />;

/** Labels and decorations per breakdown. */
const DECOR: Partial<
  Record<WebBreakdown, { display?: (v: string) => string; decorate?: (v: string) => ReactNode }>
> = {
  countries: {
    display: countryName,
    decorate: (v) => <span className="w-4 text-center">{countryFlag(v) || decorIcon(Globe)}</span>,
  },
  devices: { display: capitalize, decorate: (v) => decorIcon(DEVICE_ICON[v] ?? Monitor) },
  referrers: {
    decorate: (v) =>
      v === 'Direct / None' || v === '(none)' ? (
        decorIcon(ArrowRight)
      ) : (
        <span className="grid size-4 place-items-center rounded-[4px] bg-muted text-[10px] font-bold text-muted-foreground">
          {(v.replace(/^www\./, '')[0] ?? '?').toUpperCase()}
        </span>
      ),
  },
  errors: { decorate: () => decorIcon(CircleAlert) },
};

/** Rows open a full report for that page, source, country or device; errors open their recordings. */
function rowHref(breakdown: WebBreakdown, value: string): string | undefined {
  if (breakdown === 'errors') return href('replays', { has: 'errors', q: value });
  const filter = FILTER_FOR[breakdown];
  if (!filter || value === '(none)' || value === 'Direct / None') return undefined;
  return segmentHref(filter, value);
}

function BreakdownPanel({
  r,
  title,
  Icon,
  options,
  headers,
}: {
  r: Result;
  title: string;
  Icon: LucideIcon;
  options: BreakdownOption[];
  headers: Headers;
}) {
  const [selected, setSelected] = useState(options[0]!.key);
  const rows: BreakdownRow[] = r.breakdowns[selected] ?? [];
  const errors = selected === 'errors';
  const decor = DECOR[selected] ?? {};
  return (
    <Panel
      title={title}
      Icon={Icon}
      sql={[r.sql[r.sql.length - 2]!]}
      className="min-w-0"
      actions={
        options.length > 1 ? (
          <Segmented
            options={options.map((o) => ({ value: o.key, label: o.label }))}
            value={selected}
            onChange={setSelected}
          />
        ) : null
      }
    >
      {rows.length ? (
        <BarList
          rows={rows.map((row) => ({
            label: row.value,
            value: errors ? row.count : row.visitors,
            secondary: errors ? row.visitors : row.count,
            href: rowHref(selected, row.value),
          }))}
          headers={headers}
          decorate={decor.decorate}
          display={decor.display}
        />
      ) : (
        <Empty message="Nothing here for this period." />
      )}
    </Panel>
  );
}

const PAGES: [string, LucideIcon, BreakdownOption[], Headers] = [
  'Pages',
  FileText,
  [
    { key: 'pages', label: 'Top' },
    { key: 'entry_pages', label: 'Entry' },
    { key: 'exit_pages', label: 'Exit' },
  ],
  ['Page', 'Visitors', 'Views'],
];
const LOCATIONS: [string, LucideIcon, BreakdownOption[], Headers] = [
  'Locations',
  Globe,
  [{ key: 'countries', label: 'Countries' }],
  ['Country', 'Visitors', 'Views'],
];
const DEVICES: [string, LucideIcon, BreakdownOption[], Headers] = [
  'Devices',
  Monitor,
  [
    { key: 'devices', label: 'Device' },
    { key: 'browsers', label: 'Browser' },
    { key: 'os', label: 'OS' },
  ],
  ['Device', 'Visitors', 'Views'],
];
const ERRORS: [string, LucideIcon, BreakdownOption[], Headers] = [
  'JavaScript errors',
  CircleAlert,
  [{ key: 'errors', label: 'Errors' }],
  ['Message', 'Times', 'Visitors'],
];

function Breakdowns({
  r,
  panels,
  className,
}: {
  r: Result;
  panels: [string, LucideIcon, BreakdownOption[], Headers][];
  className: string;
}) {
  return (
    <div className={cn('grid items-start gap-x-4', className)}>
      {panels.map(([title, Icon, options, headers]) => (
        <BreakdownPanel
          key={title}
          r={r}
          title={title}
          Icon={Icon}
          options={options}
          headers={headers}
        />
      ))}
    </div>
  );
}

// ── Web vitals ──────────────────────────────────────────

const VITALS: Record<
  string,
  { good: number; poor: number; show: (n: number) => string; name: string }
> = {
  LCP: {
    good: 2500,
    poor: 4000,
    show: (n) => `${(n / 1000).toFixed(2)}s`,
    name: 'Largest Contentful Paint',
  },
  INP: {
    good: 200,
    poor: 500,
    show: (n) => `${Math.round(n)}ms`,
    name: 'Interaction to Next Paint',
  },
  CLS: { good: 0.1, poor: 0.25, show: (n) => n.toFixed(2), name: 'Cumulative Layout Shift' },
  FCP: {
    good: 1800,
    poor: 3000,
    show: (n) => `${(n / 1000).toFixed(2)}s`,
    name: 'First Contentful Paint',
  },
  TTFB: { good: 800, poor: 1800, show: (n) => `${Math.round(n)}ms`, name: 'Time to First Byte' },
};

const RATING = {
  good: { text: 'Good', className: 'bg-good/12 text-good' },
  ok: { text: 'Needs work', className: 'bg-warn/14 text-warn' },
  poor: { text: 'Poor', className: 'bg-bad/12 text-bad' },
};

function Vital({ name, p75, samples }: { name: string; p75: number; samples: number }) {
  const t = VITALS[name] ?? {
    good: Number.POSITIVE_INFINITY,
    poor: Number.POSITIVE_INFINITY,
    show: (n: number) => String(n),
    name,
  };
  const rating = p75 <= t.good ? 'good' : p75 <= t.poor ? 'ok' : 'poor';
  // Position on a scale where "poor" sits at 2/3 of the bar.
  const pos = Math.min(100, (p75 / (t.poor * 1.5)) * 100);
  return (
    <div
      className="grid content-start gap-1.5 rounded-lg border border-border p-3.5"
      title={`${t.name}: good ≤ ${t.show(t.good)}, poor > ${t.show(t.poor)}`}
    >
      <dt className="flex items-center justify-between gap-2 text-[13px] font-semibold">
        {name}
        <span
          className={cn(
            'rounded-full px-2 py-px text-[11px] font-semibold',
            RATING[rating].className,
          )}
        >
          {RATING[rating].text}
        </span>
      </dt>
      <dd className="m-0 text-[22px] leading-tight font-bold tabular-nums">{t.show(p75)}</dd>
      <div className="relative h-1.5 rounded-full bg-[linear-gradient(90deg,var(--color-good)_0_44%,var(--color-warn)_44%_66.6%,var(--color-bad)_66.6%)] opacity-80">
        <span
          className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground"
          style={{ left: `${pos}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground">
        {t.name} · {count(samples)} {samples === 1 ? 'sample' : 'samples'}
      </span>
    </div>
  );
}

function VitalsPanel({ r }: { r: Result }) {
  const metrics = Object.entries(r.vitals);
  return (
    <Panel
      title="Web vitals"
      subtitle="75th percentile, as Google rates it"
      Icon={Gauge}
      sql={[r.sql[r.sql.length - 1]!]}
      className="min-w-0"
    >
      {metrics.length ? (
        <dl className="m-0 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
          {metrics.map(([name, v]) => (
            <Vital key={name} name={name} p75={v.p75} samples={v.samples} />
          ))}
        </dl>
      ) : (
        <Empty
          Icon={Gauge}
          message="No web vitals yet. They are sent when a visitor leaves a page."
        />
      )}
    </Panel>
  );
}

// ── Tabs ────────────────────────────────────────────────

function WebReport({ r, selected, filters }: { r: Result; selected: Metric; filters: Filters }) {
  return (
    <>
      <TrafficKpis r={r} selected={selected} />
      <KeyEvents filters={filters} />
      <MainChart r={r} selected={selected} filters={filters} />
      <Breakdowns r={r} panels={[PAGES, LOCATIONS, DEVICES]} className="xl:grid-cols-3" />
    </>
  );
}

function MarketingReport({
  r,
  selected,
  filters,
}: {
  r: Result;
  selected: Metric;
  filters: Filters;
}) {
  const [panels, setPanels] = useState<HTMLElement[] | null>(null);
  const key = JSON.stringify(filters);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the filters
  useEffect(() => {
    let live = true;
    fetchConversions(filters).then(
      (c) =>
        live &&
        setPanels([
          keyEventTiles(c),
          marketingPanels(
            filters,
            c.goals.some((g) => g.role === 'conversion'),
          ),
        ]),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [key]);
  return (
    <>
      <TrafficKpis r={r} selected={selected} />
      {panels ? <Legacy key={key} render={() => panels} /> : <Loading label="Loading sources" />}
    </>
  );
}

function ErrorsAndVitals({ r }: { r: Result }) {
  const [title, Icon, options, headers] = ERRORS;
  return (
    <div className="grid items-start gap-x-4 lg:grid-cols-2">
      <BreakdownPanel r={r} title={title} Icon={Icon} options={options} headers={headers} />
      <VitalsPanel r={r} />
    </div>
  );
}

function HealthReport({ r, filters }: { r: Result; filters: Filters }) {
  return (
    <>
      <Legacy key={JSON.stringify(filters)} render={() => healthPanels(filters)} />
      <ErrorsAndVitals r={r} />
    </>
  );
}

const TAB_COPY: Record<ReportTab, string> = {
  web: 'Traffic, key events, pages, locations and devices. Click any row for its full report.',
  marketing: 'Where visitors come from and which channels, sources and campaigns convert.',
  health:
    'Whether the site is broken or slow: errors, broken pages, frustration and Core Web Vitals.',
};

const TAB_PROMPTS: Record<ReportTab, [string, AgentPrompt[]]> = {
  web: ['home', HOME_PROMPTS],
  marketing: ['marketing', MARKETING_PROMPTS],
  health: ['health', HEALTH_PROMPTS],
};

const TAB_REPORT = { web: WebReport, marketing: MarketingReport, health: HealthReport };

function parseTab(rest: string[]): ReportTab {
  const raw = rest[0] ?? 'web';
  return raw === 'marketing' || raw === 'health' ? raw : 'web';
}

function NoPageviews() {
  return (
    <Empty
      Icon={ChartColumn}
      title="No pageviews yet"
      message="Add the script tag to your site, then visit a page. Numbers appear within seconds."
      action={
        <Button render={<a href="#/settings" />} nativeButton={false}>
          <Code />
          Show the install snippet
        </Button>
      }
    />
  );
}

function TabReport({ tab, route }: { tab: ReportTab; route: Route }) {
  const filters = apiFilters();
  const { data: r, error } = usePost<Result>('/api/query', { kind: 'web', ...scope(), filters });
  if (error) return <ErrorState error={error} />;
  if (!r) return <Loading label="Loading reports" />;
  if (r.totals.pageviews === 0 && !r.previous?.pageviews) return <NoPageviews />;
  const Report = TAB_REPORT[tab];
  return <Report r={r} selected={metric(route)} filters={filters} />;
}

export function ReportsPage({ route }: { route: Route }) {
  if (route.rest[0] === 'segment') return <SegmentPage route={route} />;
  const tab = parseTab(route.rest);
  const [promptId, prompts] = TAB_PROMPTS[tab];
  return (
    <>
      <PageHeader
        title="Reports"
        description={TAB_COPY[tab]}
        actions={
          <Segmented
            options={[
              { value: 'web', label: 'Web', Icon: Globe },
              { value: 'marketing', label: 'Marketing', Icon: Megaphone },
              { value: 'health', label: 'Health', Icon: Gauge },
            ]}
            value={tab}
            onChange={(next) => go(next === 'web' ? 'reports' : `reports/${next}`)}
          />
        }
      />
      <Legacy key={route.params.getAll('f').join('|')} render={() => filterChips()} />
      <Legacy
        key={promptId}
        render={() => promptStrip(promptId, 'Ask your coding agent', prompts)}
      />
      <TabReport tab={tab} route={route} />
    </>
  );
}

// ── Segment ─────────────────────────────────────────────

/** Reports (or Marketing) with this filter added to the ones already applied. */
function reportsFilteredBy(property: string, value: string, marketing: boolean): string {
  const current = currentRoute().params;
  const next = new URLSearchParams();
  for (const k of ['project', 'from', 'to']) if (current.get(k)) next.set(k, current.get(k)!);
  for (const f of current.getAll('f')) next.append('f', f);
  next.append('f', `${property}:${value}`);
  return `#/${marketing ? 'reports/marketing' : 'reports'}?${next}`;
}

const PROPERTY_LABEL: Record<string, string> = {
  path: 'Page',
  referrer_host: 'Referrer',
  utm_source: 'UTM source',
  utm_medium: 'UTM medium',
  utm_campaign: 'UTM campaign',
  country: 'Country',
  device: 'Device',
  browser: 'Browser',
  os: 'Operating system',
};

const UTM = ['utm_source', 'utm_medium', 'utm_campaign'];

/** The breakdowns that say something new about a segment of this property. */
function segmentBreakdowns(property: string): [string, LucideIcon, BreakdownOption[], Headers][] {
  const landing: [string, LucideIcon, BreakdownOption[], Headers] = [
    'Landing pages',
    ExternalLink,
    [
      { key: 'entry_pages', label: 'Entry' },
      { key: 'pages', label: 'Top' },
      { key: 'exit_pages', label: 'Exit' },
    ],
    ['Page', 'Visitors', 'Visits'],
  ];
  const campaign: [string, LucideIcon, BreakdownOption[], Headers] = [
    'Campaign tags',
    Megaphone,
    (
      [
        { key: 'utm_campaign', label: 'Campaign' },
        { key: 'utm_medium', label: 'Medium' },
        { key: 'utm_source', label: 'Source' },
      ] as BreakdownOption[]
    ).filter((o) => o.key !== property),
    ['Value', 'Visitors', 'Visits'],
  ];
  const referrers: [string, LucideIcon, BreakdownOption[], Headers] = [
    'Referrers',
    ExternalLink,
    [{ key: 'referrers', label: 'Referrers' }],
    ['Referrer', 'Visitors', 'Visits'],
  ];
  const middle = UTM.includes(property)
    ? [campaign]
    : property !== 'referrer_host'
      ? [referrers]
      : [];
  return [landing, ...middle, LOCATIONS, DEVICES];
}

/** How a segment's number compares with all traffic. */
function VsAll({
  now,
  base,
  lowerIsBetter = false,
}: {
  now: number;
  base: number;
  lowerIsBetter?: boolean;
}) {
  if (!base) return null;
  const diff = (now - base) / base;
  if (Math.abs(diff) < 0.05) return <span className="text-muted-foreground">about average</span>;
  const good = diff > 0 !== lowerIsBetter;
  return (
    <span className={good ? 'text-good' : 'text-bad'}>
      {diff > 0 ? '+' : '−'}
      {Math.abs(diff * 100).toFixed(0)}% vs all traffic
    </span>
  );
}

function SegmentCompare({ r, all }: { r: Result; all: Result }) {
  const share = all.totals.visitors ? r.totals.visitors / all.totals.visitors : 0;
  const stat = (label: string, value: string, vs: ReactNode) => (
    <div>
      <span className="text-muted-foreground">{label} </span>
      <strong>{value}</strong> {vs}
    </div>
  );
  return (
    <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2 rounded-xl border border-border bg-card px-[18px] py-3.5 text-[13.5px] shadow-xs">
      <div>
        <strong>{percent(share, 1)}</strong>
        <span className="text-muted-foreground">
          {' '}
          of all visitors ({count(r.totals.visitors)} of {count(all.totals.visitors)})
        </span>
      </div>
      {stat(
        'Bounce rate',
        percent(r.totals.bounceRate, 0),
        <VsAll now={r.totals.bounceRate} base={all.totals.bounceRate} lowerIsBetter />,
      )}
      {stat(
        'Session length',
        duration(r.totals.avgSessionSeconds),
        <VsAll now={r.totals.avgSessionSeconds} base={all.totals.avgSessionSeconds} />,
      )}
      {stat(
        'Views per session',
        decimal(r.totals.viewsPerSession, 1),
        <VsAll now={r.totals.viewsPerSession} base={all.totals.viewsPerSession} />,
      )}
    </div>
  );
}

function SegmentReport({
  property,
  label,
  value,
  filters,
  route,
}: {
  property: string;
  label: string;
  value: string;
  filters: Filters;
  route: Route;
}) {
  const sc = scope();
  const seg = usePost<Result>('/api/query', { kind: 'web', ...sc, filters });
  const all = usePost<Result>('/api/query', {
    kind: 'web',
    ...sc,
    filters: apiFilters(),
    compare: false,
  });
  const error = seg.error ?? all.error;
  if (error) return <ErrorState error={error} />;
  if (!seg.data || !all.data) return <Loading label="Loading segment" />;
  const r = seg.data;
  if (r.totals.pageviews === 0)
    return (
      <Empty
        Icon={Search}
        title="No traffic"
        message={`No pageviews where ${label.toLowerCase()} is ${value} in this period.`}
      />
    );
  const selected = metric(route);
  return (
    <>
      <SegmentCompare r={r} all={all.data} />
      <TrafficKpis r={r} selected={selected} />
      <KeyEvents filters={filters} />
      <MainChart r={r} selected={selected} filters={filters} />
      <Breakdowns r={r} panels={segmentBreakdowns(property)} className="lg:grid-cols-2" />
      <ErrorsAndVitals r={r} />
    </>
  );
}

/** Everything about one segment of traffic: a source, campaign, page, country or device. */
function SegmentPage({ route }: { route: Route }) {
  const property = route.params.get('p') ?? '';
  const value = route.params.get('v') ?? '';
  const label = PROPERTY_LABEL[property] ?? property;
  const shown = property === 'country' ? `${countryFlag(value)} ${countryName(value)}` : value;
  // Sources live on the landing pageview, and a page is one view of a visit: keep whole sessions
  // so the rest of the visit, and its conversions, count. Countries and devices are on every event.
  const isSource = property.startsWith('utm_') || property === 'referrer_host';
  const visitLevel = isSource || property === 'path';
  const filterProperty = visitLevel ? `session.${property}` : property;
  const filters = [...apiFilters(), { property: filterProperty, value }];
  const sc = scope();
  const prompt = `Use the Anately MCP tools to analyse traffic where ${property} is "${value}" for ${sc.from}${sc.to ? ` to ${sc.to}` : ''}: query_web and query_sources with the filter {"property":"${filterProperty}","value":"${value}"}, compared with all traffic. Tell me how it performs (visitors, bounce, conversion), which landing pages and campaigns work for it, watch a few of its sessions (list_replays with that filter), and what to change.`;
  return (
    <>
      <a
        href={href(isSource ? 'reports/marketing' : 'reports')}
        className="mb-2 inline-flex items-center gap-1 text-[13px] text-muted-foreground no-underline hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Reports
      </a>
      <PageHeader
        title={shown || '(none)'}
        description={
          visitLevel
            ? `${label} · whole visits ${property === 'path' ? 'that viewed this page' : 'that came from here'}, in the selected period`
            : `${label} · everything about this segment in the selected period`
        }
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              render={<a href={reportsFilteredBy(filterProperty, value, isSource)} />}
              nativeButton={false}
            >
              <Filter />
              Filter all reports
            </Button>
            <Button
              variant="ghost"
              size="sm"
              render={
                <a
                  href={href('replays', {
                    filters: JSON.stringify([{ property: filterProperty, value }]),
                  })}
                />
              }
              nativeButton={false}
            >
              <CirclePlay />
              Watch sessions
            </Button>
            <CopyButton text={prompt} label="Ask an agent" Icon={Bot} />
          </>
        }
      />
      <SegmentReport
        property={property}
        label={label}
        value={value}
        filters={filters}
        route={route}
      />
    </>
  );
}
