/**
 * The Insights query builder: a rail of event pickers, measures, breakdowns and
 * filters. It edits `spec` in place and calls `onEdit` after each change, which
 * re-renders the page that owns the spec.
 */

import { Plus, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "./blocks.tsx";
import { EventPicker, FilterEditor, PropertyPicker } from "./filter-bar.tsx";
import { cleanFilters, type FilterRow } from "./filter-editor.ts";
import { SeriesTag } from "./insight-charts.tsx";
import { SelectMenu } from "./select-menu.tsx";

export type Kind = "trends" | "funnel" | "retention";
export type Spec = Record<string, unknown>;

export type SeriesSpec = {
	event: string;
	math?: string;
	property?: string;
	filters?: FilterRow[];
	label?: string;
};
export type StepSpec = { event: string; filters?: FilterRow[]; label?: string };

const letter = (i: number) => String.fromCharCode(65 + (i % 26));

function readBreakdowns(spec: Spec): string[] {
	const b = spec.breakdown;
	if (Array.isArray(b)) return b.filter((x): x is string => typeof x === "string");
	if (typeof b === "string" && b) return [b];
	return [];
}

function writeBreakdowns(spec: Spec, values: string[]): void {
	if (values.length === 0) delete spec.breakdown;
	else spec.breakdown = values;
}

export function sanitizeSpec(kind: Kind, spec: Spec): Spec {
	const out = structuredClone(spec) as Spec;
	const global = cleanFilters(out.filters as FilterRow[] | undefined);
	if (global) out.filters = global;
	else delete out.filters;

	const clean = <T extends { filters?: FilterRow[] }>(s: T): T => {
		const filters = cleanFilters(s.filters);
		const next = { ...s };
		if (filters) next.filters = filters;
		else delete next.filters;
		return next;
	};
	if (kind === "trends") out.series = (out.series as SeriesSpec[]).map(clean);
	if (kind === "funnel") out.steps = (out.steps as StepSpec[]).map(clean);
	if (kind === "retention") {
		for (const key of ["cohortEvent", "returnEvent"] as const) {
			const step = out[key] as StepSpec | undefined;
			if (step) out[key] = clean(step);
		}
	}
	const breakdowns = readBreakdowns(out)
		.map((v) => v.trim())
		.filter(Boolean);
	if (breakdowns.length) out.breakdown = breakdowns;
	else delete out.breakdown;
	return out;
}

const MEASURES = [
	{ value: "total", label: "Total count" },
	{ value: "unique_persons", label: "Unique people" },
	{ value: "unique_sessions", label: "Unique sessions" },
	{ value: "sum", label: "Sum of property" },
	{ value: "avg", label: "Average of property" },
];

const WINDOWS = ["1h", "1d", "3d", "7d", "14d", "30d", "90d"].map((w) => ({
	value: w,
	label: w
		.replace(/^(\d+)h$/, "$1 hour")
		.replace(/^1d$/, "1 day")
		.replace(/^(\d+)d$/, "$1 days"),
}));

const PERIODS = [
	{ value: "day", label: "Days" },
	{ value: "week", label: "Weeks" },
	{ value: "month", label: "Months" },
];

interface Ctx {
	spec: Spec;
	project?: string;
	onEdit: () => void;
}

function Rail({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div className="grid gap-2">
			<div className="text-xs font-semibold text-muted-foreground">{title}</div>
			{children}
		</div>
	);
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
	return (
		<Button type="button" variant="ghost" size="sm" className="w-fit" onClick={onClick}>
			<Plus />
			{label}
		</Button>
	);
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
	return (
		<Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={onClick}>
			<X />
		</Button>
	);
}

function Card({ children }: { children: ReactNode }) {
	return <div className="grid gap-2.5 rounded-lg border border-border p-2.5">{children}</div>;
}

/** The event row of a card, plus its filters. `target.filters` is edited in place. */
function EventCard({
	tag,
	target,
	label,
	placeholder,
	remove,
	ctx,
	children,
}: {
	tag: ReactNode;
	target: { event: string; filters?: FilterRow[] };
	label: string;
	placeholder?: string;
	remove?: ReactNode;
	ctx: Ctx;
	children?: ReactNode;
}) {
	return (
		<Card>
			<div className="flex items-center gap-2">
				{tag}
				<div className="min-w-0 flex-1 [&_button]:w-full">
					<EventPicker
						value={target.event}
						project={ctx.project}
						label={label}
						placeholder={placeholder}
						onChange={(v) => {
							target.event = v;
							ctx.onEdit();
						}}
					/>
				</div>
				{remove}
			</div>
			{children}
			<FilterEditor
				filters={target.filters ?? []}
				event={target.event}
				project={ctx.project}
				cohorts
				onChange={(next) => {
					target.filters = next;
					ctx.onEdit();
				}}
			/>
		</Card>
	);
}

/** A filter list stored directly on the spec. */
function GlobalFilters({ title, event, ctx }: { title: string; event?: string; ctx: Ctx }) {
	return (
		<Rail title={title}>
			<FilterEditor
				filters={(ctx.spec.filters as FilterRow[]) ?? []}
				event={event}
				project={ctx.project}
				cohorts
				onChange={(next) => {
					ctx.spec.filters = next;
					ctx.onEdit();
				}}
			/>
		</Rail>
	);
}

function Breakdowns({ event, ctx }: { event?: string; ctx: Ctx }) {
	const values = readBreakdowns(ctx.spec);
	const set = (next: string[]) => {
		writeBreakdowns(ctx.spec, next);
		ctx.onEdit();
	};
	const drop = (i: number) => set(values.filter((_, j) => j !== i));
	return (
		<Rail title="Break down by">
			{values.map((value, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: breakdowns are positional
				<div key={i} className="flex items-center gap-2">
					<PropertyPicker
						value={value}
						event={event}
						project={ctx.project}
						onChange={(v) => (v ? set(values.map((x, j) => (j === i ? v : x))) : drop(i))}
					/>
					<RemoveButton label="Remove breakdown" onClick={() => drop(i)} />
				</div>
			))}
			{values.length < 4 ? (
				<AddButton
					label={values.length ? "Add another" : "Add breakdown"}
					onClick={() => set([...values, ""])}
				/>
			) : null}
			{values.length > 1 ? (
				<p className="m-0 text-xs text-muted-foreground">
					Values are combined with “ · ”, e.g. Chrome · google.
				</p>
			) : null}
		</Rail>
	);
}

function TrendsBuilder({ ctx }: { ctx: Ctx }) {
	const series = ctx.spec.series as SeriesSpec[];
	const edit = (fn: () => void) => () => {
		fn();
		ctx.onEdit();
	};
	return (
		<>
			<Rail title="Measure">
				{series.map((s, i) => (
					<EventCard
						// biome-ignore lint/suspicious/noArrayIndexKey: series are positional (A, B, C…)
						key={i}
						tag={<SeriesTag i={i} />}
						target={s}
						label={`Event ${letter(i)}`}
						ctx={ctx}
						remove={
							series.length > 1 ? (
								<RemoveButton label="Remove series" onClick={edit(() => series.splice(i, 1))} />
							) : null
						}
					>
						<div className="flex flex-wrap items-center gap-2">
							<SelectMenu
								value={s.math ?? "total"}
								label="Measure"
								options={MEASURES}
								onChange={(v) => {
									s.math = v;
									ctx.onEdit();
								}}
							/>
							{s.math === "sum" || s.math === "avg" ? (
								<PropertyPicker
									value={s.property ?? ""}
									event={s.event}
									project={ctx.project}
									columns={false}
									onChange={(v) => {
										s.property = v;
										ctx.onEdit();
									}}
								/>
							) : null}
						</div>
					</EventCard>
				))}
				<AddButton
					label="Add series"
					onClick={edit(() => series.push({ event: "", math: "total", filters: [] }))}
				/>
			</Rail>
			<Breakdowns event={series[0]?.event} ctx={ctx} />
			<GlobalFilters title="Filters on all series" event={series[0]?.event} ctx={ctx} />
		</>
	);
}

function FunnelBuilder({ ctx }: { ctx: Ctx }) {
	const steps = ctx.spec.steps as StepSpec[];
	const windowValue = String(ctx.spec.window ?? "7d");
	const windows = WINDOWS.some((w) => w.value === windowValue)
		? WINDOWS
		: [...WINDOWS, { value: windowValue, label: windowValue }];
	const edit = (fn: () => void) => () => {
		fn();
		ctx.onEdit();
	};
	return (
		<>
			<Rail title="Steps">
				{steps.map((step, i) => (
					<EventCard
						// biome-ignore lint/suspicious/noArrayIndexKey: steps are positional
						key={i}
						tag={
							<span className="inline-grid size-5 flex-none place-items-center rounded-full bg-muted text-[11px] font-bold">
								{i + 1}
							</span>
						}
						target={step}
						label={`Step ${i + 1}`}
						placeholder={`Step ${i + 1} event`}
						ctx={ctx}
						remove={
							steps.length > 2 ? (
								<RemoveButton label="Remove step" onClick={edit(() => steps.splice(i, 1))} />
							) : null
						}
					/>
				))}
				<AddButton label="Add step" onClick={edit(() => steps.push({ event: "", filters: [] }))} />
			</Rail>
			<Rail title="Completed within">
				<SelectMenu
					value={windowValue}
					label="Conversion window"
					options={windows}
					onChange={(v) => {
						ctx.spec.window = v;
						ctx.onEdit();
					}}
				/>
			</Rail>
			<Breakdowns event={steps[0]?.event} ctx={ctx} />
			<GlobalFilters title="Filters on every step" event={steps[0]?.event} ctx={ctx} />
		</>
	);
}

const PERIOD_COUNTS = [4, 6, 8, 10, 12, 16, 24];

function RetentionBuilder({ ctx }: { ctx: Ctx }) {
	const { spec } = ctx;
	const cohort = spec.cohortEvent as StepSpec;
	const returned = spec.returnEvent as StepSpec;
	const periods = Number(spec.periods ?? 8);
	const counts = (PERIOD_COUNTS.includes(periods) ? PERIOD_COUNTS : [...PERIOD_COUNTS, periods]).map((n) => ({
		value: String(n),
		label: `${n} periods`,
	}));
	return (
		<>
			<Rail title="First did">
				<EventCard tag={<SeriesTag i={0} />} target={cohort} label="Cohort event" ctx={ctx} />
			</Rail>
			<Rail title="Came back and did">
				<EventCard tag={<SeriesTag i={1} />} target={returned} label="Return event" ctx={ctx} />
			</Rail>
			<Rail title="Measured in">
				<div className="flex flex-wrap items-center gap-2">
					<Segmented
						options={PERIODS}
						value={String(spec.period ?? "week")}
						onChange={(v) => {
							spec.period = v;
							ctx.onEdit();
						}}
					/>
					<SelectMenu
						value={String(periods)}
						label="Number of periods"
						options={counts}
						onChange={(v) => {
							spec.periods = Number(v);
							ctx.onEdit();
						}}
					/>
				</div>
			</Rail>
			<GlobalFilters title="Filters on both events" event={cohort.event} ctx={ctx} />
		</>
	);
}

const BUILDERS = { trends: TrendsBuilder, funnel: FunnelBuilder, retention: RetentionBuilder };

/** The query rail for one kind of analysis. Edits `spec` in place and calls `onEdit` after each change. */
export function QueryBuilder({
	kind,
	spec,
	project,
	onEdit,
	onRun,
}: {
	kind: Kind;
	spec: Spec;
	project?: string;
	onEdit: () => void;
	onRun: () => void;
}) {
	if (!Array.isArray(spec.filters)) spec.filters = [];
	const Body = BUILDERS[kind];
	return (
		<form
			className="grid gap-4"
			onSubmit={(e) => {
				e.preventDefault();
				onRun();
			}}
		>
			<Body ctx={{ spec, project, onEdit }} />
		</form>
	);
}
