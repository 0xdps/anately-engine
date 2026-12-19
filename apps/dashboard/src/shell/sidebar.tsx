import { ChevronsUpDown, Layers, Monitor, Moon, PanelLeft, Search, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Kbd } from '@/components/ui/kbd';
import { cn } from '@/lib/utils';
import logo from '../logo.webp';
import { go, href, prefs, type Route } from '../state.ts';
import { GROUPS, PAGES } from './pages.ts';

export type Theme = 'system' | 'light' | 'dark';

export const THEMES: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'System theme', Icon: Monitor },
  { value: 'light', label: 'Light theme', Icon: Sun },
  { value: 'dark', label: 'Dark theme', Icon: Moon },
];

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/** Switcher value for the All sites page; not a valid project id, so it can't clash. */
const ALL_SITES = '*all';

const rowClass =
  'flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[13.5px] font-medium text-rail-muted no-underline transition-colors hover:bg-rail-hover hover:text-rail-foreground hover:no-underline group-data-[collapsed=true]/rail:justify-center group-data-[collapsed=true]/rail:px-0';
const labelClass = 'truncate group-data-[collapsed=true]/rail:hidden';

function ProjectMark({ id, all }: { id: string; all?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-6 shrink-0 place-items-center rounded-md bg-rail-active text-xs font-bold text-rail-foreground"
    >
      {all ? <Layers className="size-3.5" /> : (id[0] ?? '?').toUpperCase()}
    </span>
  );
}

function ProjectSwitcher({ route, projects }: { route: Route; projects: string[] }) {
  const project = route.params.get('project') ?? prefs.project ?? projects[0] ?? '';
  const all = route.page === 'sites';
  const body = (
    <>
      <ProjectMark id={project} all={all} />
      <span className={cn('min-w-0 flex-1 text-left', labelClass)}>
        <span className="block text-[10.5px] font-semibold tracking-wider text-rail-muted uppercase">
          Project
        </span>
        <span className="block truncate text-[13.5px] font-semibold text-rail-foreground">
          {all ? 'All sites' : project}
        </span>
      </span>
    </>
  );
  const boxClass =
    'flex w-full items-center gap-2.5 rounded-lg border border-rail-line bg-rail-2 px-2 py-1.5 group-data-[collapsed=true]/rail:justify-center group-data-[collapsed=true]/rail:border-transparent group-data-[collapsed=true]/rail:bg-transparent group-data-[collapsed=true]/rail:px-0';
  if (projects.length <= 1)
    return (
      <div className={boxClass} title={project}>
        {body}
      </div>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(boxClass, 'cursor-pointer hover:bg-rail-hover')}
        aria-label="Project"
      >
        {body}
        <ChevronsUpDown className={cn('size-4 text-rail-muted', labelClass)} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <DropdownMenuRadioGroup
          value={all ? ALL_SITES : project}
          onValueChange={(value: string) => {
            if (value === ALL_SITES) {
              go('sites', { project: null });
              return;
            }
            prefs.project = value;
            // Leaving All sites opens the chosen site's reports.
            go(all ? 'reports' : route.page, { project: value });
          }}
        >
          <DropdownMenuRadioItem value={ALL_SITES}>All sites</DropdownMenuRadioItem>
          <DropdownMenuSeparator />
          {projects.map((p) => (
            <DropdownMenuRadioItem key={p} value={p}>
              {p}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NavLink({ id, route, projects }: { id: string; route: Route; projects: string[] }) {
  const page = PAGES[id]!;
  const active = id === route.page || (id === 'reports' && route.page === 'web');
  return (
    <li>
      <a
        // All sites has no project in its URL; the other pages need one.
        href={href(id, { project: route.params.get('project') ?? prefs.project ?? projects[0] })}
        aria-current={active ? 'page' : undefined}
        title={page.label}
        className={cn(
          rowClass,
          active && 'bg-rail-active text-rail-foreground [&_svg]:text-[#7fcfb9]',
        )}
      >
        <page.Icon className="size-[17px] shrink-0" />
        <span className={labelClass}>{page.label}</span>
      </a>
    </li>
  );
}

export function Sidebar({
  route,
  projects,
  version,
  collapsed,
  onCollapse,
  theme,
  onTheme,
  onSearch,
}: {
  route: Route;
  projects: string[];
  version: string;
  collapsed: boolean;
  onCollapse: () => void;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  onSearch: () => void;
}) {
  const current = THEMES.find((t) => t.value === theme) ?? THEMES[0]!;
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length]!;
  return (
    <nav
      aria-label="Sections"
      data-collapsed={collapsed}
      className="group/rail flex flex-col gap-1.5 bg-rail p-3 text-rail-foreground max-md:flex-row max-md:flex-wrap max-md:items-center md:sticky md:top-0 md:h-screen md:overflow-y-auto"
    >
      <div className="flex items-center justify-between gap-2 pb-2 pl-1.5 group-data-[collapsed=true]/rail:flex-col max-md:pb-0">
        <a
          href={href('reports')}
          className="flex items-center gap-2.5 text-[16.5px] font-bold tracking-tight text-rail-foreground no-underline hover:no-underline"
        >
          <img src={logo} alt="" className="h-6 w-auto flex-none" />
          <span className={labelClass}>Anately</span>
        </a>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-rail-muted hover:bg-rail-hover hover:text-rail-foreground max-md:hidden"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={onCollapse}
        >
          <PanelLeft />
        </Button>
      </div>
      <div className="max-md:hidden">
        <ProjectSwitcher route={route} projects={projects} />
      </div>
      <button
        type="button"
        data-slot="search"
        onClick={onSearch}
        title="Search and jump (⌘K)"
        className={cn(rowClass, 'my-1 cursor-pointer border border-rail-line max-md:hidden')}
      >
        <Search className="size-[15px] shrink-0" />
        <span className={cn('flex-1 text-left', labelClass)}>Search</span>
        <Kbd className={cn('bg-rail-hover text-rail-muted', labelClass)}>
          {isMac ? '⌘K' : 'Ctrl K'}
        </Kbd>
      </button>
      <div className="flex flex-1 flex-col gap-4 py-2 max-md:order-3 max-md:basis-full max-md:flex-row max-md:gap-0.5 max-md:overflow-x-auto max-md:py-0">
        {GROUPS.map((g) => (
          <div key={g.label}>
            <div className="px-2.5 pb-1 text-[10.5px] font-semibold tracking-wider text-rail-muted/80 uppercase group-data-[collapsed=true]/rail:hidden max-md:hidden">
              {g.label}
            </div>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0 max-md:flex-row">
              {g.pages.map((p) => (
                <NavLink key={p} id={p} route={route} projects={projects} />
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-0.5 border-t border-rail-line pt-2 max-md:ml-auto max-md:flex-row max-md:border-0 max-md:pt-0">
        <ul className="m-0 list-none p-0">
          <NavLink id="settings" route={route} projects={projects} />
        </ul>
        <button
          type="button"
          data-slot="theme"
          onClick={() => onTheme(next.value)}
          title={`${current.label} (click for ${next.label.toLowerCase()})`}
          className={cn(rowClass, 'cursor-pointer')}
        >
          <current.Icon className="size-4 shrink-0" />
          <span className={cn(labelClass, 'max-md:hidden')}>{current.label}</span>
        </button>
        {version ? (
          <div
            className={cn('px-2.5 pt-1 text-[11.5px] text-rail-muted max-md:hidden', labelClass)}
          >
            Anately {version}
          </div>
        ) : null}
      </div>
    </nav>
  );
}
