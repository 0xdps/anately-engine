import {
  ChartLine,
  Code,
  Filter,
  Flag,
  FlaskConical,
  type LucideIcon,
  Repeat,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { cn } from '@/lib/utils';
import { api } from '../api.ts';
import { go, prefs, scope } from '../state.ts';
import { PAGES } from './pages.ts';
import { THEMES, type Theme } from './sidebar.tsx';

interface Command {
  label: string;
  group: string;
  Icon: LucideIcon;
  hint?: string;
  run: () => void;
}

const KIND_ICON: Record<string, LucideIcon> = {
  trends: ChartLine,
  funnel: Filter,
  retention: Repeat,
};

function baseCommands(o: {
  showSql: boolean;
  onShowSql: (on: boolean) => void;
  onCompare: () => void;
  onTheme: (t: Theme) => void;
}): Command[] {
  const pages = Object.entries(PAGES)
    .filter(([key]) => key !== 'web')
    .map(([key, p]) => ({ label: p.label, group: 'Go to', Icon: p.Icon, run: () => go(key) }));
  const create = (label: string, Icon: LucideIcon, run: () => void) => ({
    label,
    group: 'Create',
    Icon,
    run,
  });
  return [
    ...pages,
    create('New trends analysis', ChartLine, () => go('insights/new/trends', { spec: null })),
    create('New funnel', Filter, () => go('insights/new/funnel', { spec: null })),
    create('New retention analysis', Repeat, () => go('insights/new/retention', { spec: null })),
    create('New feature flag', Flag, () => go('flags/new')),
    create('New experiment', FlaskConical, () => go('experiments/new')),
    {
      label: o.showSql ? 'Hide SQL' : 'Show SQL',
      group: 'Preferences',
      Icon: Code,
      hint: 'S',
      run: () => o.onShowSql(!o.showSql),
    },
    {
      label: prefs.compare ? 'Stop comparing to previous period' : 'Compare to previous period',
      group: 'Preferences',
      Icon: TrendingUp,
      run: () => {
        prefs.compare = !prefs.compare;
        o.onCompare();
      },
    },
    ...THEMES.map((t) => ({
      label: t.label,
      group: 'Preferences',
      Icon: t.Icon,
      run: () => o.onTheme(t.value),
    })),
  ];
}

/** ⌘K: jump to a page or saved analysis, create something, or change a preference. */
export function Palette({
  open,
  onOpenChange,
  ...prefsProps
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  showSql: boolean;
  onShowSql: (on: boolean) => void;
  onCompare: () => void;
  onTheme: (t: Theme) => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [saved, setSaved] = useState<Command[]>([]);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    let live = true;
    api
      .get<{ insights: { key: string; name: string; kind: string }[] }>('/api/insights', {
        project: scope().project,
      })
      .then((r) => {
        if (!live) return;
        setSaved(
          r.insights.map((i) => ({
            label: i.name,
            group: 'Saved analyses',
            Icon: KIND_ICON[i.kind] ?? Sparkles,
            run: () => go(`insights/${i.key}`),
          })),
        );
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [open]);

  const all = [...baseCommands(prefsProps), ...saved];
  const q = query.trim().toLowerCase();
  const found = q ? all.filter((c) => `${c.label} ${c.group}`.toLowerCase().includes(q)) : all;
  const current = Math.min(active, Math.max(0, found.length - 1));

  useEffect(() => {
    list.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const run = (c: Command | undefined) => {
    if (!c) return;
    onOpenChange(false);
    c.run();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = Math.max(1, found.length);
      setActive((current + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(found[current]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[14vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-border px-4">
          <Search className="size-[18px] shrink-0 text-muted-foreground" />
          <input
            data-slot="palette-input"
            className="h-12 min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] shadow-none outline-none placeholder:text-muted-foreground focus:shadow-none"
            placeholder="Search pages, saved analyses and actions…"
            aria-label="Command"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <Kbd>Esc</Kbd>
        </div>
        <div ref={list} role="listbox" className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5">
          {found.length ? null : <p className="m-0 p-4 text-muted-foreground">No matches.</p>}
          {found.map((c, i) => (
            <div key={`${c.group}:${c.label}`}>
              {c.group !== found[i - 1]?.group ? (
                <div className="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {c.group}
                </div>
              ) : null}
              <button
                type="button"
                role="option"
                data-slot="palette-item"
                data-index={i}
                aria-selected={i === current}
                onMouseMove={() => i !== current && setActive(i)}
                onClick={() => run(c)}
                className={cn(
                  'flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left text-[13.5px]',
                  i === current && 'bg-accent',
                )}
              >
                <c.Icon className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1 truncate">{c.label}</span>
                {c.hint ? <Kbd>{c.hint}</Kbd> : null}
              </button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
