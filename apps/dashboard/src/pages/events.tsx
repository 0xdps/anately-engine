/**
 * Events: the tracking plan. Every event seen in the range, its volume, its role
 * (conversion or important: Reports show those) and the description agents read.
 */

import { Activity, CircleAlert, Flag, Search, Zap } from 'lucide-react';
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
  Segmented,
} from '../components/blocks.tsx';
import { rangeDays, rangeLabel } from '../components/date-range.ts';
import { toast } from '../components/ui.ts';
import { ago, count, percent } from '../format.ts';
import { go, href, type Route, scope } from '../state.ts';

type Role = 'conversion' | 'important';

interface EventRow {
  event: string;
  count: number;
  lastSeen: string;
  description: string;
  role: Role | null;
  system: boolean;
}

interface EventDetail {
  event: string;
  sampled: number;
  lastSeen: string | null;
  description: string;
  owner: string;
  properties: {
    name: string;
    types: string[];
    coverage: number;
    examples: string[];
    description: string;
  }[];
  summary: string;
  sql: string[];
}

const ROLE_NEXT = { none: 'conversion', conversion: 'important', important: 'none' } as const;
const ROLE_UI = {
  none: {
    label: 'Mark',
    title: 'Mark as a conversion: Reports show its conversion rate overall and per source',
    tone: 'text-muted-foreground',
  },
  conversion: {
    label: 'Conversion',
    title: 'Conversion. Click to mark as important instead',
    tone: 'border-primary/40 bg-primary/10 text-primary',
  },
  important: {
    label: 'Important',
    title: 'Important. Click to clear',
    tone: 'border-amber/40 bg-amber/10 text-amber',
  },
};

const eventHref = (name: string) => href(`events/${encodeURIComponent(name)}`);

/** Cycles an event through conversion → important → none. */
function RoleToggle({ e }: { e: EventRow }) {
  const [role, setRole] = useState<keyof typeof ROLE_NEXT>(e.role ?? 'none');
  const ui = ROLE_UI[role];
  const Icon = role === 'important' ? Zap : Flag;
  const cycle = async () => {
    const next = ROLE_NEXT[role];
    try {
      await api.put(`/api/events/${encodeURIComponent(e.event)}/role`, {
        project: scope().project,
        role: next,
      });
      setRole(next);
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  };
  return (
    <Button
      variant="outline"
      size="xs"
      title={ui.title}
      aria-label={`${e.event}: ${ui.title}`}
      className={ui.tone}
      onClick={cycle}
    >
      <Icon />
      {ui.label}
    </Button>
  );
}

function EventRowView({ e, max }: { e: EventRow; max: number }) {
  const noRole = e.event === '$pageview' || e.event.startsWith('$web');
  let description: ReactNode;
  if (e.system) description = <Badge variant="secondary">Built in</Badge>;
  else if (e.description)
    description = (
      <span className="block max-w-md truncate" title={e.description}>
        {e.description}
      </span>
    );
  else
    description = (
      <a href={eventHref(e.event)} className="inline-flex items-center gap-1 text-muted-foreground">
        <CircleAlert className="size-3.5" />
        Add a description
      </a>
    );
  return (
    <TableRow>
      <TableCell>
        <a href={eventHref(e.event)} className="no-underline hover:no-underline">
          <Badge variant={e.system ? 'outline' : 'secondary'} className="font-mono">
            {e.event}
          </Badge>
        </a>
      </TableCell>
      <TableCell>{noRole ? null : <RoleToggle e={e} />}</TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-2.5">
          <Meter value={e.count / max} className="w-28" />
          <span className="min-w-14 text-right tabular-nums">{count(e.count)}</span>
        </div>
      </TableCell>
      <TableCell className="text-muted-foreground">{ago(e.lastSeen)}</TableCell>
      <TableCell>{description}</TableCell>
    </TableRow>
  );
}

type Show = 'all' | 'custom' | 'system';

function EventTable({
  data,
  show,
  query,
}: {
  data: { events: EventRow[]; undocumented: string[] };
  show: Show;
  query: string;
}) {
  const q = query.trim().toLowerCase();
  const shown = data.events.filter(
    (e) =>
      (show === 'all' || (show === 'system') === e.system) &&
      (!q || `${e.event} ${e.description}`.toLowerCase().includes(q)),
  );
  const max = Math.max(1, ...data.events.map((e) => e.count));
  const n = data.undocumented.length;
  return (
    <>
      {n ? (
        <p className="m-0 mb-4 flex items-center gap-2 rounded-lg border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-warn">
          <CircleAlert className="size-4 shrink-0" />
          {n} custom event{n === 1 ? ' has' : 's have'} no description yet. Open each one and say
          when it fires and what its properties mean.
        </p>
      ) : null}
      <Panel title={`${data.events.length} events`} Icon={Activity}>
        {shown.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>Key event</TableHead>
                <TableHead className="text-right">Volume</TableHead>
                <TableHead>Last seen</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((e) => (
                <EventRowView key={e.event} e={e} max={max} />
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty
            Icon={Search}
            message={q ? `No events match “${query}”.` : 'No events of this kind.'}
          />
        )}
      </Panel>
    </>
  );
}

function EventList({ route }: { route: Route }) {
  const sc = scope();
  const showParam = route.params.get('show');
  const show: Show = showParam === 'custom' || showParam === 'system' ? showParam : 'all';
  const [query, setQuery] = useState('');
  const { data, error } = useApi<{ events: EventRow[]; undocumented: string[] }>('/api/events', {
    project: sc.project,
    days: rangeDays(sc.from, sc.to),
  });

  let body: ReactNode;
  if (error) body = <ErrorState error={error} />;
  else if (!data) body = <Loading label="Loading events" />;
  else if (!data.events.length)
    body = (
      <Empty
        Icon={Activity}
        title="No events yet"
        message="Install the snippet or call anately.capture() and events appear here."
      />
    );
  else body = <EventTable data={data} show={show} query={query} />;

  return (
    <>
      <PageHeader
        title="Events"
        description={`Everything tracked in ${rangeLabel(sc.from, sc.to).toLowerCase()}. Describe custom events and their properties (agents read them before they query), and mark the ones that mean success as conversions: Reports show their rates.`}
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="absolute top-1/2 left-2.5 size-[15px] -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search events"
            aria-label="Search events"
            className="pl-8"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Segmented
          options={[
            { value: 'all', label: 'All' },
            { value: 'custom', label: 'Custom' },
            { value: 'system', label: 'Built in' },
          ]}
          value={show}
          onChange={(v) => go('events', { show: v === 'all' ? null : v })}
        />
      </div>
      {body}
    </>
  );
}

function Definition({ e }: { e: EventDetail }) {
  const [description, setDescription] = useState(e.description);
  const [owner, setOwner] = useState(e.owner);
  const [props, setProps] = useState(() =>
    Object.fromEntries(e.properties.map((p) => [p.name, p.description])),
  );
  const save = async (ev: FormEvent) => {
    ev.preventDefault();
    try {
      await api.put(`/api/events/${encodeURIComponent(e.event)}`, {
        project: scope().project,
        description,
        owner,
        properties: Object.fromEntries(Object.entries(props).filter(([, v]) => v)),
      });
      toast('Saved');
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  };
  const explore = [
    {
      label: 'Trend over time',
      to: href('insights/trends', {
        spec: JSON.stringify({ series: [{ event: e.event }], interval: 'day' }),
      }),
    },
    {
      label: 'Retention of people who did it',
      to: href('insights/retention', {
        spec: JSON.stringify({
          cohortEvent: { event: e.event },
          returnEvent: { event: e.event },
          period: 'week',
          periods: 8,
        }),
      }),
    },
  ];
  return (
    // One form: the property meanings in the table below save with the description.
    <form onSubmit={save}>
      <div className="grid items-start gap-x-4 lg:grid-cols-2">
        <Panel title="Definition">
          <div className="grid gap-4">
            <Field label="Description">
              <Input
                placeholder="How and when this fires, e.g. Fired when payment succeeds after checkout"
                value={description}
                onChange={(x) => setDescription(x.target.value)}
              />
            </Field>
            <Field label="Owner">
              <Input
                placeholder="team or person"
                value={owner}
                onChange={(x) => setOwner(x.target.value)}
              />
            </Field>
            <div>
              <Button type="submit">Save description</Button>
            </div>
          </div>
        </Panel>
        <Panel title="Explore">
          <ul className="m-0 grid list-none gap-2 p-0">
            {explore.map((x) => (
              <li key={x.label}>
                <a href={x.to}>{x.label}</a>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel title="Properties" sql={e.sql}>
        {e.properties.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Property</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Present on</TableHead>
                <TableHead>Examples</TableHead>
                <TableHead>Meaning</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {e.properties.map((p) => (
                <TableRow key={p.name}>
                  <TableCell>
                    <code>{p.name}</code>
                  </TableCell>
                  <TableCell>{p.types.join(', ')}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {percent(p.coverage, 0)}
                  </TableCell>
                  <TableCell className={cn('max-w-56 truncate text-muted-foreground')}>
                    {p.examples.join(', ')}
                  </TableCell>
                  <TableCell className="min-w-64">
                    <Input
                      placeholder="What this property means and which values to expect"
                      aria-label={`Description of ${p.name}`}
                      value={props[p.name] ?? ''}
                      onChange={(x) => setProps({ ...props, [p.name]: x.target.value })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty message="No properties sent with this event." />
        )}
      </Panel>
    </form>
  );
}

function EventDetailView({ name }: { name: string }) {
  const { data, error } = useApi<EventDetail>(`/api/events/${encodeURIComponent(name)}`, {
    project: scope().project,
  });
  if (error) return <ErrorState error={error} />;
  if (!data) return <Loading label="Loading event" />;
  return (
    <>
      <PageHeader
        title={data.event}
        description={data.summary}
        actions={
          <CopyButton text={`anately.capture('${data.event}', {})`} label="Copy capture code" />
        }
      />
      <Definition e={data} />
    </>
  );
}

export function EventsPage({ route }: { route: Route }) {
  const name = route.rest[0];
  return name ? <EventDetailView key={name} name={name} /> : <EventList route={route} />;
}
