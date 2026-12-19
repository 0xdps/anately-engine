import { ChartColumn, CirclePlay, Compass, Database, Flag, type LucideIcon, Plus, Settings, Users } from "lucide-react";
import type { ComponentType } from "react";
import { AddSitePage } from "../pages/add-site.tsx";
import { InsightsPage } from "../pages/insights.tsx";
import { OverviewPage } from "../pages/overview.tsx";
import { PeoplePage } from "../pages/people.tsx";
import { ReplaysPage } from "../pages/replays.tsx";
import { SettingsPage } from "../pages/settings.tsx";
import { DataPage, ReleasesPage } from "../pages/tabbed.tsx";
import type { Route } from "../state.ts";

export interface PageDef {
	label: string;
	Icon: LucideIcon;
	Component: ComponentType<{ route: Route }>;
	/** Not a destination of its own: left out of the sidebar and the ⌘K list. */
	hidden?: true;
}

export const PAGES: Record<string, PageDef> = {
	overview: { label: "Overview", Icon: ChartColumn, Component: OverviewPage },
	explore: { label: "Explore", Icon: Compass, Component: InsightsPage },
	people: { label: "People", Icon: Users, Component: PeoplePage },
	replays: { label: "Replays", Icon: CirclePlay, Component: ReplaysPage },
	releases: { label: "Releases", Icon: Flag, Component: ReleasesPage },
	data: { label: "Data", Icon: Database, Component: DataPage },
	settings: { label: "Settings", Icon: Settings, Component: SettingsPage },
	"add-site": { label: "Add a site", Icon: Plus, Component: AddSitePage, hidden: true },
};

/** The sidebar, in order. Settings sits at the bottom. */
export const NAV = ["overview", "explore", "people", "replays", "releases", "data"];

export function pageFor(route: Route): PageDef {
	return PAGES[route.page] ?? PAGES.overview!;
}
