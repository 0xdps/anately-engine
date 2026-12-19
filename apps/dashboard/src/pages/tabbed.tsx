/**
 * Releases (flags and experiments) and Data (events and SQL): two older pages each, behind
 * one nav entry. A tab is the first path segment after the page; the page below it gets
 * the route without it, so it reads its own sub-path as before.
 */

import type { ComponentType } from "react";
import { Segmented } from "../components/blocks.tsx";
import { go, type Route } from "../state.ts";
import { EventsPage } from "./events.tsx";
import { ExperimentsPage } from "./experiments.tsx";
import { FlagsPage } from "./flags.tsx";
import { SqlPage } from "./sql.tsx";

function Tabbed({
	route,
	tabs,
}: {
	route: Route;
	tabs: { value: string; label: string; Component: ComponentType<{ route: Route }> }[];
}) {
	const active = tabs.find((t) => t.value === route.rest[0]) ?? tabs[0]!;
	return (
		<>
			<div className="mb-5">
				<Segmented
					value={active.value}
					options={tabs.map((t) => ({ value: t.value, label: t.label }))}
					onChange={(value) => go(`${route.page}/${value}`)}
				/>
			</div>
			<active.Component route={{ ...route, rest: route.rest.slice(1) }} />
		</>
	);
}

export function ReleasesPage({ route }: { route: Route }) {
	return (
		<Tabbed
			route={route}
			tabs={[
				{ value: "flags", label: "Flags", Component: FlagsPage },
				{ value: "experiments", label: "Experiments", Component: ExperimentsPage },
			]}
		/>
	);
}

export function DataPage({ route }: { route: Route }) {
	return (
		<Tabbed
			route={route}
			tabs={[
				{ value: "events", label: "Events", Component: EventsPage },
				{ value: "sql", label: "SQL", Component: SqlPage },
			]}
		/>
	);
}
