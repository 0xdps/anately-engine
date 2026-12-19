import {
  Activity,
  ChartColumn,
  CirclePlay,
  Database,
  DollarSign,
  Flag,
  FlaskConical,
  Layers,
  type LucideIcon,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { EventsPage } from '../pages/events.tsx';
import { ExperimentsPage } from '../pages/experiments.tsx';
import { FlagsPage } from '../pages/flags.tsx';
import { InsightsPage } from '../pages/insights.tsx';
import { PeoplePage } from '../pages/people.tsx';
import { ReplaysPage } from '../pages/replays.tsx';
import { ReportsPage } from '../pages/reports.tsx';
import { SettingsPage } from '../pages/settings.tsx';
import { SitesPage } from '../pages/sites.tsx';
import { SqlPage } from '../pages/sql.tsx';
import { UsagePage } from '../pages/usage.tsx';
import type { Route } from '../state.ts';

export type PageDef = {
  label: string;
  Icon: LucideIcon;
} & (
  | { Component: ComponentType<{ route: Route }>; render?: never }
  /** A page not yet ported to React: a function from the route to DOM. */
  | { render: (route: Route) => Node[]; Component?: never }
);

export const PAGES: Record<string, PageDef> = {
  reports: { label: 'Reports', Icon: ChartColumn, Component: ReportsPage },
  sites: { label: 'All sites', Icon: Layers, Component: SitesPage },
  // Old #/web bookmarks land on Reports.
  web: { label: 'Reports', Icon: ChartColumn, Component: ReportsPage },
  insights: { label: 'Insights', Icon: Sparkles, Component: InsightsPage },
  users: { label: 'People', Icon: Users, Component: PeoplePage },
  replays: { label: 'Replays', Icon: CirclePlay, Component: ReplaysPage },
  flags: { label: 'Flags', Icon: Flag, Component: FlagsPage },
  experiments: { label: 'Experiments', Icon: FlaskConical, Component: ExperimentsPage },
  events: { label: 'Events', Icon: Activity, Component: EventsPage },
  sql: { label: 'SQL', Icon: Database, Component: SqlPage },
  usage: { label: 'Usage & cost', Icon: DollarSign, Component: UsagePage },
  settings: { label: 'Settings', Icon: Settings, Component: SettingsPage },
};

export const GROUPS: { label: string; pages: string[] }[] = [
  { label: 'Analytics', pages: ['reports', 'insights', 'users', 'replays'] },
  { label: 'Release', pages: ['flags', 'experiments'] },
  { label: 'Data', pages: ['events', 'sql', 'usage'] },
];

export function pageFor(route: Route): PageDef {
  return PAGES[route.page] ?? PAGES.reports!;
}
