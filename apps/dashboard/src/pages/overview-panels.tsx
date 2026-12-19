/**
 * The Overview sections that read `/api/reports/*`: key events, campaigns (channels and sources
 * with conversion rates) and site health. Also used by the segment report for its key events.
 */

import { useEffect, useState } from "react";
import { usePost } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import { api } from "../api.ts";
import { Empty, ErrorState, Loading, Segmented } from "../components/blocks.tsx";
import { LineChart, Sparkline } from "../components/charts.tsx";
import { BarList, Section } from "../components/report.tsx";
import { change, count, percent } from "../format.ts";
import { href, scope } from "../state.ts";

type Filters = { property: string; value: string }[];

export interface Goal {
	event: string;
	role: "conversion" | "important";
	description: string;
	count: number;
	visitors: number;
	rate: number;
	previous: { count: number; visitors: number; rate: number } | null;
	series: number[];
}

export interface Conversions {
	interval: string;
	buckets: number[];
	visitors: number;
	goals: Goal[];
	converted: { visitors: number; rate: number; previous: number | null };
	sql: string[];
}

interface SourceRow {
	value: string;
	visitors: number;
	sessions: number;
	converted: number;
	rate: number;
	bounceRate: number;
}

interface Health {
	interval: string;
	buckets: number[];
	errors: {
		total: number;
		previous: number;
		series: number[];
		visitors: number;
		sessions: number;
		sessionsTotal: number;
		sessionRate: number;
	};
	errorPages: { path: string; errors: number; visitors: number }[];
	notFound: { path: string; title: string; views: number; visitors: number; referrer: string }[];
	slowPages: { path: string; p75: number; samples: number }[];
	replays: {
		sessions: number;
		rageClicks: number;
		deadClicks: number;
		failedRequests: number;
		consoleErrors: number;
	} | null;
	sql: string[];
}

const body = (filters: Filters, extra: Record<string, unknown> = {}) => ({ ...scope(), filters, ...extra });

export const fetchConversions = (filters: Filters) => api.post<Conversions>("/api/reports/conversions", body(filters));

export function useConversions(filters: Filters): Conversions | null {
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

/** Change against the previous period, green when it moved the good way. */
export function Change({
	now,
	before,
	lowerIsBetter,
}: {
	now: number;
	before?: number | null;
	lowerIsBetter?: boolean;
}) {
	const c = change(now, before ?? undefined);
	if (!c || c.direction === "flat") return null;
	const good = (c.direction === "up") !== Boolean(lowerIsBetter);
	return (
		<span title="vs previous period" className={cn("text-[13px] font-medium", good ? "text-good" : "text-bad")}>
			{c.text}
		</span>
	);
}

// ── Key events ──────────────────────────────────────────

export function KeyEvents({ c }: { c: Conversions }) {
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

// ── Campaigns ───────────────────────────────────────────

const DIMENSIONS = [
	{ value: "referrer", label: "Referrer", property: "referrer_host" },
	{ value: "utm_source", label: "Source", property: "utm_source" },
	{ value: "utm_medium", label: "Medium", property: "utm_medium" },
	{ value: "utm_campaign", label: "Campaign", property: "utm_campaign" },
	{ value: "entry_page", label: "Landing page", property: "path" },
] as const;

/** Sources with how many visitors converted, and the bounce rate, each opening its segment report. */
function SourceList({ rows, property, hasGoals }: { rows: SourceRow[]; property: string | null; hasGoals: boolean }) {
	if (rows.length === 0) return <Empty message="No visitors in this period." />;
	return (
		<BarList
			rows={rows.map((r) => ({
				label: r.value,
				value: r.visitors,
				text: count(r.visitors),
				secondary: `${hasGoals ? `${percent(r.rate, 1)} converted · ` : ""}${percent(r.bounceRate, 0)} bounce`,
				href:
					property && r.value !== "(none)" && r.value !== "Direct / None"
						? href("overview/segment", { p: property, v: r.value })
						: undefined,
			}))}
		/>
	);
}

function Channels({ filters, hasGoals }: { filters: Filters; hasGoals: boolean }) {
	const { data, error } = usePost<{ rows: SourceRow[]; sql: string[] }>(
		"/api/reports/sources",
		body(filters, { dimension: "channel" }),
	);
	return (
		<Section title="Channels" sql={data?.sql} className="mt-0">
			<p className="mt-3 mb-1 text-[13px] text-muted-foreground">
				Visitors by where their first visit in this period came from.
			</p>
			{error ? (
				<ErrorState error={error} />
			) : data ? (
				<SourceList rows={data.rows} property={null} hasGoals={hasGoals} />
			) : (
				<Loading label="Loading channels" rows={4} />
			)}
		</Section>
	);
}

function Sources({ filters, hasGoals }: { filters: Filters; hasGoals: boolean }) {
	const [dimension, setDimension] = useState<(typeof DIMENSIONS)[number]["value"]>("referrer");
	const dim = DIMENSIONS.find((d) => d.value === dimension)!;
	const { data, error } = usePost<{ rows: SourceRow[]; sql: string[] }>(
		"/api/reports/sources",
		body(filters, { dimension, limit: 25 }),
	);
	return (
		<Section
			title="Sources"
			sql={data?.sql}
			className="mt-0"
			actions={
				<Segmented
					options={DIMENSIONS.map((d) => ({ value: d.value, label: d.label }))}
					value={dimension}
					onChange={setDimension}
				/>
			}
		>
			{error ? (
				<ErrorState error={error} />
			) : data ? (
				<SourceList rows={data.rows} property={dim.property} hasGoals={hasGoals} />
			) : (
				<Loading label="Loading sources" rows={4} />
			)}
		</Section>
	);
}

export function Campaigns({ filters, conversions }: { filters: Filters; conversions: Conversions | null }) {
	if (!conversions) return <Loading label="Loading campaigns" rows={4} />;
	const hasGoals = conversions.goals.some((g) => g.role === "conversion");
	return (
		<div className="mt-11 grid gap-x-12 gap-y-11 lg:grid-cols-2">
			<Channels filters={filters} hasGoals={hasGoals} />
			<Sources filters={filters} hasGoals={hasGoals} />
		</div>
	);
}

// ── Site health ─────────────────────────────────────────

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "good" | "bad" }) {
	return (
		<div className="py-4">
			<div className="text-[13px] text-muted-foreground">{label}</div>
			<div
				className={cn(
					"text-2xl font-semibold tracking-tight",
					tone === "bad" && "text-bad",
					tone === "good" && "text-good",
				)}
			>
				{value}
			</div>
			<div className="text-xs text-muted-foreground">{sub}</div>
		</div>
	);
}

const lcp = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${Math.round(ms)}ms`);

function HealthStats({ r }: { r: Health }) {
	const e = r.errors;
	const rp = r.replays;
	const notFoundViews = r.notFound.reduce((n, p) => n + p.views, 0);
	return (
		<div className="grid grid-cols-2 gap-x-8 border-b border-border md:grid-cols-3 xl:grid-cols-6">
			<Stat
				label="Errors"
				value={count(e.total)}
				sub={`vs ${count(e.previous)} before`}
				tone={e.total ? "bad" : "good"}
			/>
			<Stat
				label="Sessions with an error"
				value={percent(e.sessionRate, 1)}
				sub={`${count(e.sessions)} of ${count(e.sessionsTotal)} sessions`}
				tone={e.sessionRate > 0.02 ? "bad" : undefined}
			/>
			<Stat label="Visitors affected" value={count(e.visitors)} sub="saw at least one error" />
			<Stat
				label="Broken pages"
				value={count(r.notFound.length)}
				sub={r.notFound.length ? `${count(notFoundViews)} views of "not found" pages` : "none found"}
				tone={r.notFound.length ? "bad" : "good"}
			/>
			{rp ? (
				<Stat
					label="Frustration"
					value={count(rp.rageClicks + rp.deadClicks)}
					sub={`${count(rp.rageClicks)} rage · ${count(rp.deadClicks)} dead clicks in ${count(rp.sessions)} recordings`}
				/>
			) : null}
			{rp ? (
				<Stat
					label="Failed requests"
					value={count(rp.failedRequests)}
					sub={`${count(rp.consoleErrors)} console errors in recordings`}
					tone={rp.failedRequests ? "bad" : undefined}
				/>
			) : null}
		</div>
	);
}

function HealthLists({ r }: { r: Health }) {
	return (
		<div className="mt-11 grid gap-x-12 gap-y-11 lg:grid-cols-3">
			<Section title="Where errors happen" sql={[r.sql[3]!]} className="mt-0">
				{r.errorPages.length ? (
					<BarList
						rows={r.errorPages.map((p) => ({
							label: p.path,
							value: p.errors,
							secondary: `${count(p.visitors)} visitors`,
							href: href("replays", { has: "errors", url: p.path }),
						}))}
					/>
				) : (
					<p className="mt-3 mb-0 text-sm text-muted-foreground">No errors.</p>
				)}
			</Section>
			<Section title="Pages that look broken" sql={[r.sql[4]!]} className="mt-0">
				{r.notFound.length ? (
					<BarList
						rows={r.notFound.map((p) => ({
							label: <span title={p.title}>{p.path}</span>,
							value: p.views,
							text: `${count(p.views)} views`,
							secondary: p.referrer,
						}))}
					/>
				) : (
					<p className="mt-3 mb-0 text-sm text-muted-foreground">
						No pages with a "not found" title or a /404 path.
					</p>
				)}
			</Section>
			<Section title="Slowest pages" sql={[r.sql[5]!]} className="mt-0">
				{r.slowPages.length ? (
					<BarList
						rows={r.slowPages.map((p) => ({
							label: p.path,
							value: p.p75,
							text: lcp(p.p75),
							secondary: `${count(p.samples)} samples`,
						}))}
					/>
				) : (
					<p className="mt-3 mb-0 text-sm text-muted-foreground">
						Needs 5+ Largest Contentful Paint samples per page.
					</p>
				)}
			</Section>
		</div>
	);
}

export function SiteHealth({ filters }: { filters: Filters }) {
	const { data: r, error } = usePost<Health>("/api/reports/health", body(filters));
	if (error) return <ErrorState error={error} />;
	if (!r) return <Loading label="Checking site health" rows={4} />;
	return (
		<>
			<Section title="Site health" sql={[r.sql[0]!, r.sql[2]!]}>
				<HealthStats r={r} />
				<div className="mt-6">
					{r.errors.total ? (
						<LineChart
							buckets={r.buckets}
							series={[{ label: "Errors", values: r.errors.series }]}
							interval={r.interval}
							height={180}
							type="bar"
							legend={false}
						/>
					) : (
						<p className="m-0 text-sm text-muted-foreground">
							No JavaScript errors in this period. All clear.
						</p>
					)}
				</div>
			</Section>
			<HealthLists r={r} />
		</>
	);
}
