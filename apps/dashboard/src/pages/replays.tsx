/**
 * Replays: the list of recorded sessions with filters, patterns across
 * sessions, and the player (replay-player.tsx).
 */

import {
  Bot,
  CircleAlert,
  CirclePlay,
  Code,
  ExternalLink,
  Filter,
  Globe,
  Layers,
  type LucideIcon,
  Monitor,
  MousePointer,
  Play,
  Search,
  Smartphone,
  Tablet,
  Zap,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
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
  PageHeader,
  Panel,
} from '../components/blocks.tsx';
import { cleanFilters, type FilterRow, filterEditor } from '../components/filter-editor.ts';
import { eventPicker } from '../components/picker.ts';
import { SelectMenu } from '../components/select-menu.tsx';
import { ago, dateTime, duration } from '../format.ts';
import { Legacy } from '../shell/legacy.tsx';
import { go, href, type Route, scope } from '../state.ts';
import { ReplayPlayer, rememberList } from './replay-player.tsx';

interface ReplayListItem {
  session: string;
  person: string;
  started: string;
  durationSeconds: number;
  activeSeconds: number | null;
  pages: number;
  clicks: number;
  rageClicks: number;
  deadClicks: number | null;
  errors: number;
  consoleErrors: number;
  failedRequests: number;
  url: string;
  device: string;
}

interface ReplayPage {
  enabled: boolean;
  total: number;
  replays: ReplayListItem[];
}

const SIGNALS: { value: string; label: string; Icon: LucideIcon }[] = [
  { value: 'errors', label: 'Errors', Icon: CircleAlert },
  { value: 'rage_clicks', label: 'Rage clicks', Icon: Zap },
  { value: 'dead_clicks', label: 'Dead clicks', Icon: MousePointer },
  { value: 'console_errors', label: 'Console errors', Icon: Code },
  { value: 'failed_requests', label: 'Failed requests', Icon: Globe },
];

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'longest', label: 'Longest' },
  { value: 'most_active', label: 'Most active' },
  { value: 'most_errors', label: 'Most errors' },
  { value: 'most_frustrated', label: 'Most frustrated' },
] as const;

// 'any' stands for no minimum: a radio item can't carry an empty value.
const MIN_LENGTHS = [
  { value: 'any', label: 'Any length' },
  { value: '10', label: '10s or longer' },
  { value: '30', label: '30s or longer' },
  { value: '60', label: '1 min or longer' },
  { value: '300', label: '5 min or longer' },
];

const PAGE_SIZE = 50;

const replayOff = (
  <Empty
    Icon={CirclePlay}
    title="Session replay is off"
    message="Enable R2 in your Cloudflare account, then run anately upgrade."
  />
);

// ── Filters ─────────────────────────────────────────────

/** The list's filters, as read from and written to the URL. */
interface ListState {
  q: string;
  has: string[];
  url: string;
  did: string;
  not: string;
  min: string;
  sort: string;
  filters: FilterRow[];
}

function parseFilters(raw: string | null): FilterRow[] {
  try {
    return JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
}

function readState(p: URLSearchParams): ListState {
  return {
    q: p.get('q') ?? '',
    // Older links used ?errors=1.
    has: (p.get('has') ?? (p.get('errors') === '1' ? 'errors' : '')).split(',').filter(Boolean),
    url: p.get('url') ?? '',
    did: p.get('did') ?? '',
    not: p.get('not') ?? '',
    min: p.get('min') ?? '',
    sort: p.get('sort') ?? 'newest',
    filters: parseFilters(p.get('filters')),
  };
}

function apply(s: ListState): void {
  const filters = cleanFilters(s.filters);
  go('replays', {
    q: s.q || null,
    has: s.has.join(',') || null,
    url: s.url || null,
    did: s.did || null,
    not: s.not || null,
    min: s.min || null,
    sort: s.sort === 'newest' ? null : s.sort,
    filters: filters?.length ? JSON.stringify(filters) : null,
    errors: null,
  });
}

function apiParams(s: ListState) {
  const sc = scope();
  const filters = cleanFilters(s.filters);
  return {
    project: sc.project,
    from: sc.from,
    to: sc.to,
    search: s.q || undefined,
    has: s.has.join(',') || undefined,
    url: s.url || undefined,
    did_event: s.did || undefined,
    not_event: s.not || undefined,
    min_duration: s.min || undefined,
    sort: s.sort,
    filters: filters?.length ? JSON.stringify(filters) : undefined,
    limit: PAGE_SIZE,
  };
}

const extraCount = (s: ListState) =>
  [s.url, s.did, s.not, s.min].filter(Boolean).length + (cleanFilters(s.filters)?.length ?? 0);

function SignalChips({ s }: { s: ListState }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a toolbar of toggles, not a form fieldset
    <div role="group" aria-label="Only sessions with" className="flex flex-wrap gap-1.5">
      {SIGNALS.map(({ value, label, Icon }) => {
        const on = s.has.includes(value);
        return (
          <Button
            key={value}
            variant="outline"
            size="sm"
            aria-pressed={on}
            className={cn('rounded-full', on && 'border-primary bg-primary/10 text-primary')}
            onClick={() =>
              apply({ ...s, has: on ? s.has.filter((x) => x !== value) : [...s.has, value] })
            }
          >
            <Icon />
            {label}
          </Button>
        );
      })}
    </div>
  );
}

/** URL, did/never-did events, length and property filters. The pickers and filter editor are legacy widgets. */
function MoreFilters({ s }: { s: ListState }) {
  // Edits collect here and apply together; the pickers and editor change it in place.
  const [draft] = useState(() => structuredClone(s));
  const [url, setUrl] = useState(s.url);
  const project = scope().project;
  return (
    <div className="mb-4 grid gap-4 rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Visited a URL containing">
          <Input
            placeholder="/checkout"
            aria-label="Visited URL containing"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </Field>
        <Field label="Did this event">
          <Legacy
            render={() =>
              eventPicker({
                value: draft.did,
                placeholder: 'Any event',
                onChange: (v) => (draft.did = v),
              })
            }
          />
        </Field>
        <Field label="But never did">
          <Legacy
            render={() =>
              eventPicker({
                value: draft.not,
                placeholder: 'No exclusion',
                onChange: (v) => (draft.not = v),
              })
            }
          />
        </Field>
        <Field label="Length">
          <SelectMenu
            value={draft.min || 'any'}
            options={MIN_LENGTHS}
            label="Minimum length"
            onChange={(v) => apply({ ...draft, url: url.trim(), min: v === 'any' ? '' : v })}
          />
        </Field>
      </div>
      <Field label="Where any event matches">
        <Legacy render={() => filterEditor(draft.filters, () => {}, { cohorts: true, project })} />
      </Field>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => apply({ ...draft, url: url.trim() })}>
          Apply filters
        </Button>
        {extraCount(s) ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => go('replays', { has: s.has.join(',') || null, q: s.q || null })}
          >
            Clear
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Toolbar({ s }: { s: ListState }) {
  const extra = extraCount(s);
  const [open, setOpen] = useState(extra > 0);
  const [q, setQ] = useState(s.q);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-80">
          <Search className="absolute top-1/2 left-2.5 size-[14px] -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search sessions, people, URLs, clicked elements, errors…"
            aria-label="Search sessions"
            className="pl-8"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && apply({ ...s, q: q.trim() })}
          />
        </div>
        <SignalChips s={s} />
        <span className="flex-1" />
        <Button
          variant={extra ? 'secondary' : 'ghost'}
          size="sm"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Filter />
          {extra ? `Filters · ${extra}` : 'More filters'}
        </Button>
        <SelectMenu
          value={s.sort}
          options={SORTS}
          label="Sort"
          align="end"
          onChange={(v) => apply({ ...s, sort: v })}
        />
      </div>
      {open ? <MoreFilters s={s} /> : null}
    </>
  );
}

// ── List ────────────────────────────────────────────────

function SignalBadges({ x }: { x: ReplayListItem }) {
  const badges: [number | null, string, LucideIcon, string][] = [
    [x.errors, 'JavaScript errors', CircleAlert, 'bg-bad/10 text-bad'],
    [x.rageClicks, 'Rage clicks', Zap, 'bg-warn/12 text-warn'],
    [x.deadClicks, 'Dead clicks', MousePointer, 'bg-warn/12 text-warn'],
    [x.consoleErrors, 'Console errors', Code, 'bg-bad/10 text-bad'],
    [x.failedRequests, 'Failed requests', Globe, 'bg-bad/10 text-bad'],
  ];
  const shown = badges.filter(([n]) => n);
  if (!shown.length) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {shown.map(([n, title, Icon, tone]) => (
        <Badge key={title} title={title} className={tone}>
          <Icon />
          {n}
        </Badge>
      ))}
    </span>
  );
}

const deviceIcon = (device: string) =>
  device.startsWith('mobile') ? Smartphone : device.startsWith('tablet') ? Tablet : Monitor;

function ReplayRow({ x }: { x: ReplayListItem }) {
  const DeviceIcon = deviceIcon(x.device);
  return (
    <TableRow>
      <TableCell>
        <a
          href={href(`replays/${x.session}`)}
          title={dateTime(x.started)}
          data-replay={x.session}
          className="group flex items-center gap-2.5 text-foreground no-underline hover:no-underline"
        >
          <span className="grid size-6 place-items-center rounded-full bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground">
            <Play className="size-[11px] fill-current" />
          </span>
          <span className="grid">
            <span className="font-semibold group-hover:text-primary">{ago(x.started)}</span>
            <span className="text-xs text-muted-foreground">{dateTime(x.started)}</span>
          </span>
        </a>
      </TableCell>
      <TableCell className="max-w-40 truncate">
        <a href={href(`users/${encodeURIComponent(x.person)}`)}>{x.person.slice(0, 20)}</a>
      </TableCell>
      <TableCell>
        {duration(x.durationSeconds)}
        {x.activeSeconds != null ? (
          <span className="text-muted-foreground"> · {duration(x.activeSeconds)} active</span>
        ) : null}
      </TableCell>
      <TableCell className="text-right tabular-nums">{x.pages || '—'}</TableCell>
      <TableCell className="text-right tabular-nums">{x.clicks}</TableCell>
      <TableCell>
        <SignalBadges x={x} />
      </TableCell>
      <TableCell className="max-w-56 truncate text-muted-foreground" title={x.url}>
        {x.url.replace(/^https?:\/\//, '')}
      </TableCell>
      <TableCell className="text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <DeviceIcon className="size-3.5" />
          {x.device}
        </span>
      </TableCell>
    </TableRow>
  );
}

function ReplayTable({ first, s }: { first: ReplayPage; s: ListState }) {
  const [rows, setRows] = useState(first.replays);
  const [loading, setLoading] = useState(false);
  // Previous/next on the player walk this list.
  useEffect(
    () =>
      rememberList(
        rows.map((x) => x.session),
        location.hash.split('?')[1] ?? '',
      ),
    [rows],
  );
  const more = async () => {
    setLoading(true);
    try {
      const next = await api.get<ReplayPage>('/api/replays', {
        ...apiParams(s),
        offset: rows.length,
      });
      setRows([...rows, ...next.replays]);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Panel
      title={`${first.total.toLocaleString('en-US')} recording${first.total === 1 ? '' : 's'}`}
      subtitle={SORTS.find((o) => o.value === s.sort)?.label}
    >
      <Table>
        <TableHeader>
          <TableRow>
            {[
              'Session',
              'Person',
              'Length',
              'Pages',
              'Clicks',
              'Signals',
              'First page',
              'Device',
            ].map((h, i) => (
              <TableHead key={h} className={i === 3 || i === 4 ? 'text-right' : undefined}>
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((x) => (
            <ReplayRow key={x.session} x={x} />
          ))}
        </TableBody>
      </Table>
      {rows.length < first.total ? (
        <div className="mt-3 flex justify-center">
          <Button variant="ghost" disabled={loading} onClick={more}>
            {loading
              ? 'Loading more…'
              : `Load ${Math.min(PAGE_SIZE, first.total - rows.length)} more`}
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}

function ReplayResults({ s }: { s: ListState }) {
  const { data, error } = useApi<ReplayPage>('/api/replays', apiParams(s));
  if (error) return <ErrorState error={error} />;
  if (!data) return <Loading label="Loading recordings" />;
  if (!data.enabled) return replayOff;
  if (data.replays.length) return <ReplayTable first={data} s={s} />;
  if (s.q || s.has.length || extraCount(s))
    return (
      <Empty
        Icon={Search}
        title="No matches"
        message="No recorded sessions match these filters in this period."
        action={
          <Button variant="ghost" size="sm" onClick={() => go('replays', {})}>
            Clear filters
          </Button>
        }
      />
    );
  return (
    <Empty
      Icon={CirclePlay}
      title="No recordings yet"
      message='Set data-replay-sample-rate="0.1" on the script tag to record 10% of sessions. Inputs are masked. Loading Anately cookieless? Replay waits for consent unless you also add data-replay-cookieless="true".'
      action={
        <Button variant="outline" render={<a href={href('settings')} />} nativeButton={false}>
          <Code />
          Install snippet
        </Button>
      }
    />
  );
}

function ReplayList({ route }: { route: Route }) {
  const s = readState(route.params);
  const agentPrompt = () => {
    const parts = s.has.map((x) => x.replace('_', ' '));
    return `Using the Anately MCP tools, run analyse_replays${parts.length ? ` on sessions with ${parts.join(' and ')}` : ''}${s.url ? ` that visited ${s.url}` : ''} for ${scope().from}, then open the worst examples with summarise_replay and replay_snapshot. Tell me what is frustrating users and where in the code to fix it.`;
  };
  return (
    <>
      <PageHeader
        title="Replays"
        description="Recorded sessions with a timeline agents can read. Filter by what went wrong, where people went and what they did."
        actions={
          <>
            <CopyButton text={agentPrompt} label="Ask an agent" Icon={Bot} />
            <Button
              variant="ghost"
              size="sm"
              render={<a href={href('replays/patterns')} />}
              nativeButton={false}
            >
              <Layers />
              Patterns
            </Button>
          </>
        }
      />
      <Toolbar s={s} />
      <ReplayResults s={s} />
    </>
  );
}

// ── Patterns across sessions ────────────────────────────

interface Finding {
  what: string;
  occurrences: number;
  sessions: number;
  examples: { session: string; t: number; at: string }[];
}

interface Analysis {
  enabled: boolean;
  analysed: number;
  matching: number;
  skipped: number;
  rageClicks: Finding[];
  deadClicks: Finding[];
  errors: Finding[];
  failedRequests: Finding[];
  consoleErrors: Finding[];
  exitPages: Finding[];
}

function FindingList({ findings, hint }: { findings: Finding[]; hint: string }) {
  if (!findings.length) return <p className="m-0 text-muted-foreground">{hint}</p>;
  return (
    <ul className="m-0 grid list-none gap-3 p-0">
      {findings.map((f) => (
        <li key={f.what} className="grid gap-1 border-b border-border pb-3 last:border-0 last:pb-0">
          <div className="font-medium [overflow-wrap:anywhere]">{f.what}</div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {f.sessions} session{f.sessions === 1 ? '' : 's'} · {f.occurrences}×
            {f.examples.map((e) => (
              <a
                key={`${e.session}${e.t}`}
                href={href(`replays/${e.session}`, { t: String(e.t) })}
                className="inline-flex items-center gap-1"
              >
                <Play className="size-2.5 fill-current" />
                {e.at}
              </a>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

const PATTERNS: [keyof Analysis, string, LucideIcon, string][] = [
  ['rageClicks', 'Rage-clicked', Zap, 'No rage clicks.'],
  ['deadClicks', 'Dead clicks', MousePointer, 'No clicks on controls that did nothing.'],
  ['errors', 'Errors', CircleAlert, 'No JavaScript errors.'],
  ['failedRequests', 'Failed requests', Globe, 'No failed requests.'],
  ['consoleErrors', 'Console errors', Code, 'No console errors.'],
  ['exitPages', 'Where frustrated sessions ended', ExternalLink, 'No sessions with problems.'],
];

function PatternResults() {
  const sc = scope();
  const { data: a, error } = useApi<Analysis>('/api/replays/analyse', {
    project: sc.project,
    from: sc.from,
    to: sc.to,
    limit: 100,
  });
  if (error) return <ErrorState error={error} />;
  if (!a) return <Loading label="Analysing sessions" />;
  if (!a.enabled) return replayOff;
  return (
    <>
      <p className="mt-0 mb-4 text-[13px] text-muted-foreground">
        {a.analysed} of {a.matching} sessions analysed
        {a.skipped
          ? ` (${a.skipped} not summarised yet: sessions are summarised hourly, about 30 minutes after they end)`
          : ''}
        .
      </p>
      <div className="grid items-start gap-x-4 lg:grid-cols-2">
        {PATTERNS.map(([key, title, Icon, hint]) => (
          <Panel key={key} title={title} Icon={Icon} className="min-w-0">
            <FindingList findings={a[key] as Finding[]} hint={hint} />
          </Panel>
        ))}
      </div>
    </>
  );
}

function Patterns() {
  return (
    <>
      <PageHeader
        title="Replay patterns"
        description="What frustrates people across recent sessions in this period. Each finding links to the moment it happened."
        actions={
          <Button
            variant="ghost"
            size="sm"
            render={<a href={href('replays')} />}
            nativeButton={false}
          >
            <CirclePlay />
            All recordings
          </Button>
        }
      />
      <PatternResults />
    </>
  );
}

export function ReplaysPage({ route }: { route: Route }): ReactNode {
  const sub = route.rest[0];
  if (sub === 'patterns') return <Patterns />;
  if (sub) return <ReplayPlayer key={sub} session={sub} route={route} />;
  return <ReplayList key={route.params.toString()} route={route} />;
}
