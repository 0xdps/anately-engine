/**
 * SQL: one read-only SELECT against the events table, with a highlighted
 * editor, the column list, and the result as a table or a bar chart.
 */

import { ChartColumn, Code, Database, Play, Table as TableIcon } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '../api.ts';
import { COLUMN_OPTIONS } from '../catalog.ts';
import {
  CopyButton,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  Panel,
  Segmented,
} from '../components/blocks.tsx';
import { BarList } from '../components/charts.tsx';
import { count } from '../format.ts';
import { type Route, scope } from '../state.ts';

const SQL_KEYWORDS = new Set(
  'SELECT FROM WHERE AND OR NOT GROUP BY ORDER LIMIT OFFSET AS ON JOIN LEFT INNER OUTER WITH CASE WHEN THEN ELSE END IN IS NULL LIKE DISTINCT HAVING DESC ASC UNION ALL COUNT SUM AVG MIN MAX COALESCE CAST BETWEEN EXISTS OVER PARTITION'.split(
    ' ',
  ),
);

/** Minimal SQL highlighting: strings, comments, numbers and keywords. */
function highlight(sql: string): ReactNode[] {
  const out: ReactNode[] = [];
  const token =
    /('(?:[^']|'')*'?)|(--[^\n]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|([\s\S])/g;
  let i = 0;
  for (const m of sql.matchAll(token)) {
    const key = i++;
    if (m[1])
      out.push(
        <span key={key} className="text-primary">
          {m[1]}
        </span>,
      );
    else if (m[2])
      out.push(
        <span key={key} className="text-muted-foreground italic">
          {m[2]}
        </span>,
      );
    else if (m[3])
      out.push(
        <span key={key} className="text-amber">
          {m[3]}
        </span>,
      );
    else if (m[4] && SQL_KEYWORDS.has(m[4].toUpperCase()))
      out.push(
        <span key={key} className="font-semibold text-foreground">
          {m[4]}
        </span>,
      );
    else out.push(m[0]);
  }
  return [...out, '\n'];
}

const EVENT_COLUMNS: { name: string; type: string; description: string }[] = [
  { name: 'event', type: 'text', description: 'Event name, e.g. $pageview.' },
  { name: 'ts_ms', type: 'int', description: 'Timestamp, epoch milliseconds.' },
  { name: 'project', type: 'text', description: 'Project id. Always filter on it.' },
  ...COLUMN_OPTIONS.map((c) => ({ name: c.name, type: 'text', description: c.description })),
  { name: 'props', type: 'json', description: "Event properties. json_extract(props, '$.plan')." },
  { name: 'person_props', type: 'json', description: 'Person properties when the event arrived.' },
  { name: 'flags', type: 'json', description: 'Flag variants active at the time.' },
];

interface Result {
  columns: string[];
  rows: Record<string, unknown>[];
  summary: string;
  ms: number;
}

const toCsv = (r: Result) =>
  [
    r.columns.join(','),
    ...r.rows.map((row) => r.columns.map((c) => JSON.stringify(row[c] ?? '')).join(',')),
  ].join('\n');

function Cell({ value }: { value: unknown }) {
  if (value === null) return <TableCell className="text-muted-foreground">null</TableCell>;
  if (typeof value === 'number')
    return <TableCell className="text-right tabular-nums">{String(value)}</TableCell>;
  return <TableCell>{String(value)}</TableCell>;
}

function ResultPanel({ r }: { r: Result }) {
  const [view, setView] = useState<'table' | 'chart'>('table');
  // The first numeric column after the label column can be charted.
  const numericCol = r.columns.find(
    (c, i) =>
      i > 0 &&
      r.rows.length > 0 &&
      r.rows.every((row) => typeof row[c] === 'number' || row[c] === null),
  );
  let body: ReactNode;
  if (!r.rows.length) body = <Empty Icon={TableIcon} message="The query returned no rows." />;
  else if (view === 'chart' && numericCol)
    body = (
      <BarList
        rows={r.rows.slice(0, 50).map((row) => ({
          label: String(row[r.columns[0]!] ?? 'null'),
          value: Number(row[numericCol] ?? 0),
        }))}
        headers={[r.columns[0]!, numericCol]}
        limit={20}
      />
    );
  else
    body = (
      <Table>
        <TableHeader>
          <TableRow>
            {r.columns.map((c) => (
              <TableHead key={c}>{c}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {r.rows.map((row, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: result rows have no identity
            <TableRow key={i}>
              {r.columns.map((c) => (
                <Cell key={c} value={row[c]} />
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  return (
    <Panel
      title={`${count(r.rows.length)} ${r.rows.length === 1 ? 'row' : 'rows'}`}
      subtitle={`${r.summary} · ${r.ms} ms`}
      Icon={TableIcon}
      actions={
        <>
          {numericCol ? (
            <Segmented
              options={[
                { value: 'table', label: 'Table', Icon: TableIcon },
                { value: 'chart', label: 'Chart', Icon: ChartColumn },
              ]}
              value={view}
              onChange={setView}
            />
          ) : null}
          <CopyButton text={() => toCsv(r)} label="CSV" />
        </>
      }
    >
      {body}
    </Panel>
  );
}

const editorText =
  'm-0 min-h-[220px] px-3.5 py-3 font-mono text-[13px] leading-[1.6] [tab-size:2] break-words whitespace-pre-wrap';

export function SqlPage({ route }: { route: Route }) {
  const project = scope().project;
  const [query, setQuery] = useState(
    () =>
      route.params.get('query') ??
      `SELECT event, COUNT(*) AS n\nFROM events\nWHERE project = '${project ?? 'default'}'\n  AND ts_ms >= ${Date.now() - 7 * 86_400_000}\nGROUP BY event\nORDER BY n DESC`,
  );
  const [state, setState] = useState<{ result?: Result; error?: unknown; running?: boolean }>({});
  const editor = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLPreElement>(null);

  const run = async () => {
    setState({ running: true });
    const started = performance.now();
    try {
      const r = await api.post<Omit<Result, 'ms'>>('/api/sql', { project, query });
      setState({ result: { ...r, ms: Math.round(performance.now() - started) } });
      // replaceState, not go(): the URL is shareable without a hashchange that re-renders the page.
      const params = new URLSearchParams(route.params);
      params.set('query', query);
      history.replaceState(null, '', `#/sql?${params}`);
    } catch (error) {
      setState({ error });
    }
  };

  const insert = (text: string) => {
    const el = editor.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    setQuery(query.slice(0, a) + text + query.slice(b));
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = a + text.length;
      el.focus();
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void run();
    } else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      insert('  ');
    }
  };

  return (
    <>
      <PageHeader
        title="SQL"
        description="One read-only SELECT against your events. Timestamps are epoch milliseconds in ts_ms."
      />
      <div className="grid items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Database className="size-[15px] text-primary" />
            events
          </div>
          <p className="m-0 mt-1 mb-2 text-xs text-muted-foreground">
            Click a column to insert it.
          </p>
          <ul className="m-0 grid list-none gap-px p-0">
            {EVENT_COLUMNS.map((c) => (
              <li key={c.name}>
                <button
                  type="button"
                  data-slot="schema-col"
                  title={c.description}
                  onClick={() => insert(c.name)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 text-left hover:bg-muted"
                >
                  <code className="text-xs">{c.name}</code>
                  <span className="text-[11px] text-muted-foreground">{c.type}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <div className="min-w-0">
          <Panel title="Query" Icon={Code}>
            <div className="relative overflow-hidden rounded-lg border border-input bg-muted/40">
              <pre
                ref={mirror}
                aria-hidden="true"
                className={`${editorText} pointer-events-none absolute inset-0 overflow-hidden`}
              >
                {highlight(query)}
              </pre>
              <textarea
                ref={editor}
                data-slot="sql-editor"
                aria-label="SQL query"
                rows={12}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                onScroll={(e) => {
                  if (!mirror.current) return;
                  mirror.current.scrollTop = e.currentTarget.scrollTop;
                  mirror.current.scrollLeft = e.currentTarget.scrollLeft;
                }}
                className={`${editorText} relative block w-full resize-y bg-transparent text-transparent caret-foreground outline-none selection:bg-primary/20`}
              />
            </div>
            <div className="mt-3 flex items-center gap-3">
              <Button onClick={() => void run()} disabled={state.running}>
                <Play />
                Run query
              </Button>
              <span className="text-xs text-muted-foreground">
                <Kbd>⌘</Kbd> + <Kbd>Enter</Kbd>
              </span>
            </div>
          </Panel>
          {state.running ? <Loading label="Running" /> : null}
          {state.error ? <ErrorState error={state.error} /> : null}
          {state.result ? <ResultPanel r={state.result} /> : null}
        </div>
      </div>
    </>
  );
}
