/**
 * People: identified users, anonymous device counts, and saved cohorts.
 */

import { ChevronLeft, ChevronRight, Layers, Search, Users } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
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
import { api } from '../api.ts';
import { invalidateValues } from '../catalog.ts';
import {
  Avatar,
  CopyButton,
  Empty,
  ErrorState,
  Field,
  Kpis,
  Loading,
  Meter,
  PageHeader,
  Panel,
  Segmented,
} from '../components/blocks.tsx';
import { cleanFilters, type FilterRow, filterEditor } from '../components/filter-editor.ts';
import { eventPicker } from '../components/picker.ts';
import { toast } from '../components/ui.ts';
import { ago, count, dateTime, initials } from '../format.ts';
import { Legacy } from '../shell/legacy.tsx';
import { go, href, type Route, scope } from '../state.ts';

interface PersonSummary {
  id: string;
  properties: Record<string, unknown>;
  firstSeen: string;
  lastSeen: string;
}

interface PeopleStats {
  identified: number;
  anonymousDevices: number;
  days: number;
}

interface Cohort {
  key: string;
  name: string;
  filters: { property: string; op?: string; value?: unknown }[];
  didEvent: string | null;
  from: string | number;
  count: number;
  retention: string;
}

interface Person {
  id: string;
  identified: boolean;
  properties: Record<string, unknown>;
  firstSeen: string | null;
  lastSeen: string | null;
  devices: string[];
  recentEvents: {
    event: string;
    time: string;
    path: string;
    session: string;
    properties: Record<string, unknown>;
  }[];
  replays: { session: string; started: string; errors: number; url: string }[];
  summary: string;
  sql: string[];
}

const show = (v: unknown): string =>
  v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);

const preview = (props: Record<string, unknown>) =>
  Object.entries(props)
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${show(v)}`)
    .join(', ');

/** The best human label for a person: name, then email, then id. */
function personLabel(
  id: string,
  props: Record<string, unknown>,
): { primary: string; secondary: string | null } {
  const name = show(props.name);
  const email = show(props.email);
  if (name) return { primary: name, secondary: email || id };
  if (email) return { primary: email, secondary: email === id ? null : id };
  return { primary: id, secondary: null };
}

const OP_TEXT: Record<string, string> = {
  eq: 'is',
  neq: 'is not',
  in: 'is any of',
  not_in: 'is none of',
  contains: 'contains',
  not_contains: 'does not contain',
  gt: '>',
  gte: '≥',
  lt: '<',
  lte: '≤',
  is_set: 'is set',
  is_not_set: 'is not set',
};

function cohortLabel(c: Cohort): string {
  const bits = [
    ...c.filters.map((f) =>
      [
        f.property,
        OP_TEXT[f.op ?? 'eq'] ?? f.op,
        Array.isArray(f.value) ? f.value.join(', ') : show(f.value),
      ]
        .filter(Boolean)
        .join(' '),
    ),
    c.didEvent ? `did ${c.didEvent}` : null,
  ].filter(Boolean);
  return bits.length ? bits.join(', ') : 'everyone with events';
}

// ── Cohorts ─────────────────────────────────────────────

const blankFilters = (): FilterRow[] => [{ property: '', op: 'eq', value: '' }];

/** Live count of the people matching a draft cohort, debounced. */
function useCohortEstimate(project: string | undefined) {
  const [text, setText] = useState('');
  const req = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const recount = (filters: FilterRow[], didEvent: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const id = ++req.current;
      const body = {
        project,
        filters: cleanFilters(filters) ?? [],
        didEvent: didEvent || undefined,
      };
      if (!body.filters.length && !body.didEvent) {
        setText('Add a person property or a did-event to see how many people match.');
        return;
      }
      setText('Counting…');
      api.post<{ count: number }>('/api/cohorts/count', body).then(
        (r) =>
          id === req.current &&
          setText(
            `${count(r.count)} ${r.count === 1 ? 'person matches' : 'people match'} in the last 90 days.`,
          ),
        () =>
          id === req.current &&
          setText('Could not count this definition yet. Check the filter values.'),
      );
    }, 250);
  };
  return { text, recount };
}

function CohortForm({ onSaved }: { onSaved: () => void }) {
  const project = scope().project;
  const [name, setName] = useState('');
  // The filter editor and event picker are DOM widgets that edit these in place.
  const filters = useRef(blankFilters());
  const didEvent = useRef('');
  const [round, setRound] = useState(0);
  const estimate = useCohortEstimate(project);
  const recount = () => estimate.recount(filters.current, didEvent.current);
  // biome-ignore lint/correctness/useExhaustiveDependencies: count once per fresh form
  useEffect(recount, [round]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = cleanFilters(filters.current) ?? [];
    if (!name.trim()) return toast('Name the cohort', 'error');
    if (!cleaned.length && !didEvent.current.trim())
      return toast('Add a person property or a did-event', 'error');
    try {
      await api.post('/api/cohorts', {
        project,
        name: name.trim(),
        filters: cleaned,
        didEvent: didEvent.current.trim() || undefined,
      });
    } catch (err) {
      return toast(err instanceof Error ? err.message : 'Could not save the cohort', 'error');
    }
    toast('Cohort saved');
    invalidateValues('cohort');
    setName('');
    filters.current = blankFilters();
    didEvent.current = '';
    setRound(round + 1);
    onSaved();
  };

  return (
    <form className="mt-5 grid gap-4 border-t border-border pt-5" onSubmit={submit}>
      <Field label="Name">
        <Input
          required
          placeholder="Name, e.g. Pro plan"
          aria-label="Cohort name"
          className="max-w-sm"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <div className="grid gap-1.5">
        <span className="text-[13px] font-semibold">Person properties</span>
        <Legacy
          key={`f${round}`}
          render={() => filterEditor(filters.current, recount, { project, personOnly: true })}
        />
      </div>
      <div className="grid gap-1.5">
        <span className="text-[13px] font-semibold">Did event</span>
        <Legacy
          key={`e${round}`}
          render={() =>
            eventPicker({
              value: '',
              project,
              label: 'Did event',
              placeholder: 'Optional — people who did this event',
              onChange: (v) => {
                didEvent.current = v;
                recount();
              },
            })
          }
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit">Save cohort</Button>
        <p className="m-0 text-xs text-muted-foreground" aria-live="polite">
          {estimate.text}
        </p>
      </div>
    </form>
  );
}

function CohortRow({ c, onDeleted }: { c: Cohort; onDeleted: () => void }) {
  const remove = async () => {
    if (!confirm(`Delete cohort “${c.name}”?`)) return;
    await api.delete(`/api/cohorts/${encodeURIComponent(c.key)}`, { project: scope().project });
    toast(`Deleted ${c.name}`);
    onDeleted();
  };
  return (
    <TableRow>
      <TableCell className="font-semibold">{c.name}</TableCell>
      <TableCell className="whitespace-normal text-muted-foreground">{cohortLabel(c)}</TableCell>
      <TableCell className="text-right tabular-nums">{count(c.count)}</TableCell>
      <TableCell className="text-right">
        <Button variant="ghost" size="sm" render={<a href={c.retention} />} nativeButton={false}>
          Retention
        </Button>
        <Button variant="ghost" size="sm" onClick={remove}>
          Delete
        </Button>
      </TableCell>
    </TableRow>
  );
}

function Cohorts() {
  const { data, error, reload } = useApi<{ cohorts: Cohort[] }>('/api/cohorts', {
    project: scope().project,
  });
  let list: ReactNode;
  if (error) list = <ErrorState error={error} />;
  else if (!data) list = <p className="m-0 text-muted-foreground">Loading cohorts…</p>;
  else if (!data.cohorts.length)
    list = (
      <Empty
        Icon={Layers}
        title="No cohorts yet"
        message="Save a filter below. Counts update live, and each cohort links to its retention."
      />
    );
  else
    list = (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Cohort</TableHead>
            <TableHead>Definition</TableHead>
            <TableHead className="text-right">People</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.cohorts.map((c) => (
            <CohortRow key={c.key} c={c} onDeleted={reload} />
          ))}
        </TableBody>
      </Table>
    );
  return (
    <Panel
      title="Cohorts"
      subtitle="Counts update live. Each cohort links to its retention."
      Icon={Layers}
    >
      {list}
      <CohortForm onSaved={reload} />
    </Panel>
  );
}

// ── People list ─────────────────────────────────────────

/** The most common property keys, shown as their own columns. */
function topKeys(persons: PersonSummary[], limit: number): string[] {
  const seen = new Map<string, number>();
  for (const p of persons)
    for (const k of Object.keys(p.properties)) seen.set(k, (seen.get(k) ?? 0) + 1);
  return [...seen.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => k);
}

function PersonCell({ id, props }: { id: string; props: Record<string, unknown> }) {
  const label = personLabel(id, props);
  return (
    <a
      href={href(`users/${encodeURIComponent(id)}`)}
      className="flex items-center gap-2.5 text-foreground no-underline hover:no-underline"
    >
      <Avatar title={id} text={initials(label.primary)} />
      <span className="grid min-w-0">
        <span className="truncate font-semibold hover:text-primary">{label.primary}</span>
        {label.secondary ? (
          <span className="truncate text-xs text-muted-foreground">{label.secondary}</span>
        ) : null}
      </span>
    </a>
  );
}

function PropCell({ k, value }: { k: string; value: unknown }) {
  const v = show(value);
  if (!v) return <span className="text-muted-foreground">–</span>;
  if (k === 'plan' || k.endsWith('_plan') || k === 'role')
    return <Badge variant="secondary">{v}</Badge>;
  return (
    <span className="block max-w-56 truncate" title={v}>
      {v}
    </span>
  );
}

const PAGE_SIZE = 25;

function PeopleTable({ persons }: { persons: PersonSummary[] }) {
  const [page, setPage] = useState(0);
  const keys = topKeys(persons, 4)
    .filter((k) => k !== 'name' && k !== 'email')
    .slice(0, 3);
  const pages = Math.max(1, Math.ceil(persons.length / PAGE_SIZE));
  const rows = persons.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            {['Person', ...keys, 'First seen', 'Last seen'].map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <PersonCell id={p.id} props={p.properties} />
              </TableCell>
              {keys.map((k) => (
                <TableCell key={k}>
                  <PropCell k={k} value={p.properties[k]} />
                </TableCell>
              ))}
              <TableCell className="text-muted-foreground">{dateTime(p.firstSeen)}</TableCell>
              <TableCell>{ago(p.lastSeen)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {pages > 1 ? (
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            {page * PAGE_SIZE + 1}–{Math.min(persons.length, (page + 1) * PAGE_SIZE)} of{' '}
            {count(persons.length)}
            {persons.length >= 100 ? ' most recently active' : ''}
          </span>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous page"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next page"
              disabled={page >= pages - 1}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function PeopleSearch({ q }: { q: string }) {
  const [value, setValue] = useState(q);
  return (
    <search className="relative w-64">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go('users', { q: value });
        }}
      >
        <Search className="absolute top-1/2 left-2.5 size-[15px] -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Search by id or property value"
          aria-label="Search people"
          className="pl-8"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </form>
    </search>
  );
}

function PeopleList({ q }: { q: string }) {
  const { data, error } = useApi<{
    persons: PersonSummary[];
    stats: PeopleStats;
    summary: string;
    sql?: string[];
  }>('/api/persons', { project: scope().project, query: q, limit: 100 });
  if (error) return <ErrorState error={error} />;
  if (!data) return <Loading label="Loading people" />;
  const { stats } = data;
  const total = stats.identified + stats.anonymousDevices;
  const share = total ? stats.identified / total : 0;
  return (
    <>
      <Kpis
        tiles={[
          {
            label: 'Identified people',
            value: count(stats.identified),
            sub: 'Called anately.identify()',
          },
          {
            label: `Anonymous devices (${stats.days}d)`,
            value: count(stats.anonymousDevices),
            sub: 'Visited without signing in',
          },
          {
            label: 'Identified share',
            value: total ? `${Math.round(share * 100)}%` : '–',
            sub: <Meter value={share} className="mt-1" />,
          },
        ]}
      />
      <Panel
        title="Identified people"
        subtitle={data.summary}
        sql={data.sql}
        actions={<PeopleSearch q={q} />}
      >
        {data.persons.length ? (
          <PeopleTable persons={data.persons} />
        ) : (
          <Empty
            Icon={Users}
            title={q ? 'No matches' : 'No identified people yet'}
            message={
              q
                ? `No identified people match "${q}".`
                : 'Call anately.identify(userId) after login. Anonymous devices still count in the overview above.'
            }
          />
        )}
      </Panel>
    </>
  );
}

// ── Person ──────────────────────────────────────────────

function PersonActivity({ p }: { p: Person }) {
  return (
    <Panel title="Devices and sessions">
      <p className="m-0 mb-2 text-muted-foreground">
        First seen {p.firstSeen ? dateTime(p.firstSeen) : 'never'}, last seen{' '}
        {p.lastSeen ? ago(p.lastSeen) : 'never'}.
      </p>
      {p.devices.length ? (
        <p className="m-0 mb-2">
          {p.devices.length} linked device{p.devices.length === 1 ? '' : 's'}.
        </p>
      ) : null}
      {p.replays.length ? (
        <ul className="m-0 grid list-none gap-1.5 p-0">
          {p.replays.map((r) => (
            <li key={r.session} className="flex items-center gap-2">
              <a href={href(`replays/${r.session}`)}>{dateTime(r.started)}</a>
              {r.errors ? <Badge className="bg-bad/10 text-bad">{r.errors} errors</Badge> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-muted-foreground">No recorded sessions.</p>
      )}
    </Panel>
  );
}

function PersonDetail({ id }: { id: string }) {
  const { data: p, error } = useApi<Person>(`/api/persons/${encodeURIComponent(id)}`, {
    project: scope().project,
  });
  if (error) return <ErrorState error={error} />;
  if (!p) return <Loading label="Loading person" />;
  const label = personLabel(p.id, p.properties);
  const props = Object.entries(p.properties);
  return (
    <>
      <div className="flex items-start gap-4">
        <Avatar title={p.id} text={initials(label.primary)} size={52} />
        <div className="min-w-0 flex-1">
          <PageHeader
            title={label.primary}
            description={p.summary}
            actions={<CopyButton text={p.id} label="Copy id" />}
          />
        </div>
      </div>
      <div className="grid items-start gap-x-4 lg:grid-cols-2">
        <Panel title="Properties">
          {props.length ? (
            <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
              {props.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="m-0 break-all">{show(v)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <Empty
              message={
                p.identified
                  ? 'No properties set.'
                  : 'Anonymous device: identify() has not been called.'
              }
            />
          )}
        </Panel>
        <PersonActivity p={p} />
      </div>
      <Panel title="Recent events" sql={p.sql}>
        {p.recentEvents.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Page</TableHead>
                <TableHead>Properties</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.recentEvents.map((e) => (
                <TableRow key={`${e.time}${e.event}${e.session}`}>
                  <TableCell className="text-muted-foreground">{dateTime(e.time)}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="font-mono">
                      {e.event}
                    </Badge>
                  </TableCell>
                  <TableCell>{e.path}</TableCell>
                  <TableCell className="max-w-80 truncate text-muted-foreground">
                    {preview(e.properties)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty message="No events in the last 90 days." />
        )}
      </Panel>
    </>
  );
}

export function PeoplePage({ route }: { route: Route }) {
  const id = route.rest[0];
  if (id) return <PersonDetail key={id} id={id} />;
  const tab = route.params.get('tab') === 'cohorts' ? 'cohorts' : 'people';
  const q = route.params.get('q') ?? '';
  return (
    <>
      <PageHeader
        title="People"
        description={
          tab === 'cohorts'
            ? 'Saved cohorts: reusable groups of people for filters, funnels and retention.'
            : 'Identified users from anately.identify(), and how much traffic is still anonymous.'
        }
        actions={
          <Segmented
            options={[
              { value: 'people', label: 'People', Icon: Users },
              { value: 'cohorts', label: 'Cohorts', Icon: Layers },
            ]}
            value={tab}
            onChange={(v) => go('users', { tab: v === 'people' ? null : v })}
          />
        }
      />
      {tab === 'cohorts' ? <Cohorts /> : <PeopleList key={q} q={q} />}
    </>
  );
}
