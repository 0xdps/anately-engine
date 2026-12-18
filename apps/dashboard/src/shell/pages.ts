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
import { eventsPage, sqlPage } from '../pages/data.ts';
import { experimentsPage } from '../pages/experiments.ts';
import { flagsPage } from '../pages/flags.ts';
import { insightsPage } from '../pages/insights.ts';
import { peoplePage } from '../pages/people.ts';
import { replaysPage } from '../pages/replays.ts';
import { settingsPage } from '../pages/settings.ts';
import { sitesPage } from '../pages/sites.ts';
import { usagePage } from '../pages/usage.ts';
import { webPage } from '../pages/web.ts';
import type { Route } from '../state.ts';

export interface PageDef {
  label: string;
  Icon: LucideIcon;
  /** A page not yet ported to React: a function from the route to DOM. */
  render: (route: Route) => Node[];
}

export const PAGES: Record<string, PageDef> = {
  reports: { label: 'Reports', Icon: ChartColumn, render: webPage },
  sites: { label: 'All sites', Icon: Layers, render: sitesPage },
  // Old #/web bookmarks land on Reports.
  web: { label: 'Reports', Icon: ChartColumn, render: webPage },
  insights: { label: 'Insights', Icon: Sparkles, render: insightsPage },
  users: { label: 'People', Icon: Users, render: peoplePage },
  replays: { label: 'Replays', Icon: CirclePlay, render: replaysPage },
  flags: { label: 'Flags', Icon: Flag, render: flagsPage },
  experiments: { label: 'Experiments', Icon: FlaskConical, render: experimentsPage },
  events: { label: 'Events', Icon: Activity, render: eventsPage },
  sql: { label: 'SQL', Icon: Database, render: sqlPage },
  usage: { label: 'Usage & cost', Icon: DollarSign, render: usagePage },
  settings: { label: 'Settings', Icon: Settings, render: settingsPage },
};

export const GROUPS: { label: string; pages: string[] }[] = [
  { label: 'Analytics', pages: ['reports', 'insights', 'users', 'replays'] },
  { label: 'Release', pages: ['flags', 'experiments'] },
  { label: 'Data', pages: ['events', 'sql', 'usage'] },
];

export function pageFor(route: Route): PageDef {
  return PAGES[route.page] ?? PAGES.reports!;
}
