/**
 * Dashboard filters live in the URL as repeated `f=property:value` params,
 * e.g. `#/overview?f=path:/pricing&f=country:GB`, so filtered views can be shared
 * and constructed by agents.
 */

import { X } from "lucide-react";
import { currentRoute, go } from "./state.ts";

interface UrlFilter {
	property: string;
	value: string;
}

function urlFilters(): UrlFilter[] {
	return currentRoute()
		.params.getAll("f")
		.map((f) => {
			const i = f.indexOf(":");
			return i > 0 ? { property: f.slice(0, i), value: f.slice(i + 1) } : null;
		})
		.filter((f): f is UrlFilter => f !== null);
}

/** Filters as API filter objects. */
export function apiFilters(): { property: string; value: string }[] {
	return urlFilters().map((f) => ({ property: f.property, value: f.value }));
}

const chipLabel = (f: UrlFilter) =>
	f.property.startsWith("session.")
		? `visits where ${f.property.slice(8)} is ${f.value}`
		: `${f.property} is ${f.value}`;

/** The active URL filters as removable chips. */
export function FilterChips() {
	const filters = urlFilters();
	if (filters.length === 0) return null;
	const route = currentRoute();
	const remove = (f: UrlFilter) => {
		const params = new URLSearchParams(route.params);
		const rest = params.getAll("f").filter((x) => x !== `${f.property}:${f.value}`);
		params.delete("f");
		for (const x of rest) params.append("f", x);
		go([route.page, ...route.rest].join("/"), Object.fromEntries(params), false);
	};
	return (
		<fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0" aria-label="Active filters">
			{filters.map((f) => (
				<button
					key={`${f.property}:${f.value}`}
					type="button"
					title="Remove filter"
					onClick={() => remove(f)}
					className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium hover:border-foreground/30"
				>
					{chipLabel(f)}
					<X className="size-3" aria-hidden="true" />
				</button>
			))}
		</fieldset>
	);
}
