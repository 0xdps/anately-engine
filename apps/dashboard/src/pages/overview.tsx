/**
 * Overview: the page a site opens to. One scrolling report in flat sections: traffic with its
 * chart, key events, pages, sources, countries, devices, web vitals and errors, then campaigns
 * and site health (still the older panels). Each section has the SQL behind it.
 *
 * One `/api/query` kind=web fetch powers most of it; key events come from `/api/reports/conversions`.
 * The drill-down for one segment (a page, source, country…) is `#/overview/segment`.
 */

import type { BreakdownRow, WebBreakdown } from "@anately/core/insights/web";
import { Bot, ChartColumn, Code } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePost } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import { CopyButton, Empty, ErrorState, Loading, Segmented } from "../components/blocks.tsx";
import { LineChart, Sparkline } from "../components/charts.tsx";
import { HOME_PROMPTS } from "../components/prompts.ts";
import { BarList, type BarRow, Metric, Section, StatRow } from "../components/report.tsx";
import { type Conversions, fetchConversions, healthPanels, marketingPanels } from "../components/report-panels.ts";
import { apiFilters, filterChips } from "../filters.ts";
import { capitalize, change, count, countryFlag, countryName, decimal, duration, percent } from "../format.ts";
import { Legacy } from "../shell/legacy.tsx";
import { href, type Route, scope } from "../state.ts";
import {
	DECOR,
	type Filters,
	type Result,
	rowHref,
	SegmentPage,
	metric as selectedMetric,
	setMetric,
	usePrevious,
	VITALS,
} from "./reports.tsx";

// ── Changes ─────────────────────────────────────────────

/** Change against the previous period, green when it moved the good way. */
function Change({ now, before, lowerIsBetter }: { now: number; before?: number | null; lowerIsBetter?: boolean }) {
	const c = change(now, before ?? undefined);
	if (!c || c.direction === "flat") return null;
	const good = (c.direction === "up") !== Boolean(lowerIsBetter);
	return (
		<span title="vs previous period" className={cn("text-[13px] font-medium", good ? "text-good" : "text-bad")}>
			{c.text}
		</span>
	);
}

// ── Traffic ─────────────────────────────────────────────

function Traffic({ r, filters, selected }: { r: Result; filters: Filters; selected: "visitors" | "pageviews" }) {
	const previous = usePrevious(r, selected, filters);
	const t = r.totals;
	const p = r.previous;
	const label = selected === "visitors" ? "Visitors" : "Pageviews";
	return (
		<Section
			title="Traffic"
			sql={[r.sql[0]!, r.sql[p ? 2 : 1]!]}
			actions={
				<Segmented
					options={[
						{ value: "visitors", label: "Visitors" },
						{ value: "pageviews", label: "Pageviews" },
					]}
					value={selected}
					onChange={setMetric}
				/>
			}
		>
			<div className="grid items-start gap-x-12 gap-y-6 pt-5 lg:grid-cols-[minmax(0,1fr)_280px]">
				<div className="min-w-0">
					<Metric
						label={label}
						value={count(t[selected])}
						delta={<Change now={t[selected]} before={p?.[selected]} />}
						note={p ? `vs ${count(p[selected])}` : undefined}
					/>
					<div className="mt-4">
						<LineChart
							buckets={r.timeseries.buckets}
							series={[{ label, values: r.timeseries[selected], previous }]}
							interval={r.interval}
							height={240}
							type="area"
						/>
					</div>
				</div>
				<div>
					<StatRow
						label="Pageviews"
						value={count(t.pageviews)}
						delta={<Change now={t.pageviews} before={p?.pageviews} />}
					/>
					<StatRow
						label="Sessions"
						value={count(t.sessions)}
						delta={<Change now={t.sessions} before={p?.sessions} />}
					/>
					<StatRow
						label="Bounce rate"
						value={percent(t.bounceRate, 0)}
						delta={<Change now={t.bounceRate} before={p?.bounceRate} lowerIsBetter />}
					/>
					<StatRow
						label="Session length"
						value={duration(t.avgSessionSeconds)}
						delta={<Change now={t.avgSessionSeconds} before={p?.avgSessionSeconds} />}
					/>
					<StatRow
						label="Views per session"
						value={decimal(t.viewsPerSession, 1)}
						delta={<Change now={t.viewsPerSession} before={p?.viewsPerSession} />}
					/>
				</div>
			</div>
		</Section>
	);
}

// ── Key events ──────────────────────────────────────────

function KeyEvents({ c }: { c: Conversions }) {
	if (c.goals.length === 0) return null;
	return (
		<Section title="Key events" sql={c.sql}>
			{c.goals.map((g) => (
				<div
					key={g.event}
					className="grid grid-cols-[minmax(0,1.4fr)_110px_130px_minmax(0,1fr)] items-center gap-4 border-b border-border py-2.5 text-sm"
				>
					<a
						href={href(`data/events/${encodeURIComponent(g.event)}`)}
						className="truncate font-mono text-[13px] text-foreground no-underline hover:underline"
					>
						{g.event}
					</a>
					<span>
						<b>{count(g.visitors)}</b> <span className="text-muted-foreground">visitors</span>
					</span>
					<span className="flex items-center gap-2">
						{percent(g.rate, 1)}
						<Change now={g.rate} before={g.previous?.rate} />
					</span>
					{g.series.length > 1 ? <Sparkline values={g.series} height={26} /> : <span />}
				</div>
			))}
		</Section>
	);
}

// ── Breakdowns ──────────────────────────────────────────

const FLAGS_AND_NAMES = (selected: WebBreakdown, value: string): string => {
	if (selected === "countries") return `${countryFlag(value)} ${countryName(value)}`.trim();
	if (selected === "devices") return capitalize(value);
	return value;
};

function rowsOf(selected: WebBreakdown, rows: BreakdownRow[]): BarRow[] {
	const errors = selected === "errors";
	const DecorIcon = DECOR[selected]?.decorate;
	return rows.map((row) => ({
		label: (
			<span className="inline-flex items-center gap-2">
				{DecorIcon && selected !== "countries" ? DecorIcon(row.value) : null}
				{FLAGS_AND_NAMES(selected, row.value)}
			</span>
		),
		value: errors ? row.count : row.visitors,
		secondary: errors ? `${count(row.visitors)} visitors` : `${count(row.count)} views`,
		href: rowHref(selected, row.value),
	}));
}

function Breakdown({
	r,
	title,
	options,
}: {
	r: Result;
	title: string;
	options: { key: WebBreakdown; label: string }[];
}) {
	const [selected, setSelected] = useState(options[0]!.key);
	const rows = r.breakdowns[selected] ?? [];
	return (
		<Section
			title={title}
			className="mt-0"
			sql={[r.sql[r.sql.length - 2]!]}
			actions={
				options.length > 1 ? (
					<Segmented
						options={options.map((o) => ({ value: o.key, label: o.label }))}
						value={selected}
						onChange={setSelected}
					/>
				) : null
			}
		>
			{rows.length ? (
				<BarList rows={rowsOf(selected, rows)} />
			) : (
				<Empty message="Nothing here for this period." />
			)}
		</Section>
	);
}

const BREAKDOWNS: [string, { key: WebBreakdown; label: string }[]][] = [
	[
		"Pages",
		[
			{ key: "pages", label: "Top" },
			{ key: "entry_pages", label: "Entry" },
			{ key: "exit_pages", label: "Exit" },
		],
	],
	[
		"Sources",
		[
			{ key: "referrers", label: "Referrer" },
			{ key: "utm_source", label: "Source" },
			{ key: "utm_medium", label: "Medium" },
			{ key: "utm_campaign", label: "Campaign" },
		],
	],
	["Countries", [{ key: "countries", label: "Countries" }]],
	[
		"Devices",
		[
			{ key: "devices", label: "Device" },
			{ key: "browsers", label: "Browser" },
			{ key: "os", label: "OS" },
		],
	],
];

// ── Vitals and errors ───────────────────────────────────

function VitalCell({ name, p75 }: { name: string; p75: number }) {
	const t = VITALS[name];
	if (!t) return null;
	const rating = p75 <= t.good ? "good" : p75 <= t.poor ? "ok" : "poor";
	return (
		<div title={`${t.name}: good ≤ ${t.show(t.good)}, poor > ${t.show(t.poor)}`} className="py-4">
			<div className="text-[13px] text-muted-foreground">{name}</div>
			<span className="text-2xl font-semibold tracking-tight">{t.show(p75)}</span>{" "}
			<span
				className={cn(
					"text-[13px] font-medium",
					rating === "good" && "text-good",
					rating === "ok" && "text-muted-foreground",
					rating === "poor" && "text-bad",
				)}
			>
				{rating === "good" ? "Good" : rating === "ok" ? "Needs work" : "Poor"}
			</span>
		</div>
	);
}

function Vitals({ r }: { r: Result }) {
	const metrics = Object.entries(r.vitals);
	return (
		<Section title="Web vitals" sql={[r.sql[r.sql.length - 1]!]}>
			{metrics.length ? (
				<div className="grid grid-cols-2 gap-x-8 border-b border-border md:grid-cols-5">
					{metrics.map(([name, v]) => (
						<VitalCell key={name} name={name} p75={v.p75} />
					))}
				</div>
			) : (
				<p className="mt-3 mb-0 text-sm text-muted-foreground">
					No web vitals yet. They are sent when a visitor leaves a page.
				</p>
			)}
		</Section>
	);
}

function Errors({ r }: { r: Result }) {
	const rows = r.breakdowns.errors ?? [];
	if (rows.length === 0) return null;
	return (
		<Section title="JavaScript errors" sql={[r.sql[r.sql.length - 2]!]}>
			<BarList rows={rowsOf("errors", rows)} />
		</Section>
	);
}

// ── Page ────────────────────────────────────────────────

/** Campaigns and site health keep their older panels until they are redone. */
function MarketingAndHealth({ c, filters }: { c: Conversions | null; filters: Filters }) {
	const key = JSON.stringify(filters);
	return (
		<>
			<Section title="Campaigns">
				{c ? (
					<Legacy
						key={`m${key}`}
						render={() =>
							marketingPanels(
								filters,
								c.goals.some((g) => g.role === "conversion"),
							)
						}
					/>
				) : (
					<Loading label="Loading campaigns" />
				)}
			</Section>
			<Section title="Site health">
				<Legacy key={`h${key}`} render={() => healthPanels(filters)} />
			</Section>
		</>
	);
}

function useConversions(filters: Filters): Conversions | null {
	const [c, setC] = useState<Conversions | null>(null);
	const key = JSON.stringify(filters);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the filters
	useEffect(() => {
		let live = true;
		fetchConversions(filters).then(
			(next) => live && setC(next),
			() => undefined,
		);
		return () => {
			live = false;
		};
	}, [key]);
	return c;
}

function NoPageviews() {
	return (
		<Empty
			Icon={ChartColumn}
			title="No pageviews yet"
			message="Add the script tag to your site, then visit a page. Numbers appear within seconds."
			action={
				<Button render={<a href="#/settings" />} nativeButton={false}>
					<Code />
					Show the install snippet
				</Button>
			}
		/>
	);
}

function Report({ r, route }: { r: Result; route: Route }) {
	const filters = apiFilters();
	const conversions = useConversions(filters);
	return (
		<>
			<Traffic r={r} filters={filters} selected={selectedMetric(route)} />
			{conversions ? <KeyEvents c={conversions} /> : null}
			<div className="mt-11 grid gap-x-12 gap-y-11 lg:grid-cols-2">
				{BREAKDOWNS.map(([title, options]) => (
					<Breakdown key={title} r={r} title={title} options={options} />
				))}
			</div>
			<Vitals r={r} />
			<Errors r={r} />
			<MarketingAndHealth c={conversions} filters={filters} />
		</>
	);
}

export function OverviewPage({ route }: { route: Route }) {
	return route.rest[0] === "segment" ? <SegmentPage route={route} /> : <Overview route={route} />;
}

function Overview({ route }: { route: Route }) {
	const filters = apiFilters();
	const { data: r, error } = usePost<Result>("/api/query", { kind: "web", ...scope(), filters });
	const prompt = HOME_PROMPTS.find((p) => p.title === "Weekly report") ?? HOME_PROMPTS[0]!;
	return (
		<>
			<div className="mb-6 flex flex-wrap items-center gap-3">
				<div className="min-w-0 flex-1">
					<Legacy key={route.params.getAll("f").join("|")} render={() => filterChips()} />
				</div>
				<CopyButton text={prompt.prompt} label="Ask your agent" Icon={Bot} />
			</div>
			{error ? (
				<ErrorState error={error} />
			) : !r ? (
				<Loading label="Loading overview" />
			) : r.totals.pageviews === 0 && !r.previous?.pageviews ? (
				<NoPageviews />
			) : (
				<Report r={r} route={route} />
			)}
		</>
	);
}
