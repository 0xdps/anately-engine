/**
 * The building blocks of the redesigned pages: flat sections divided by hairlines, a big
 * number, a column of small stats and a bar list. Each section can show the SQL behind it.
 */

import { type ReactNode, useState } from "react";
import { cn } from "@/lib/utils";
import { SqlPane } from "./blocks.tsx";

/** A titled block with a hairline under its header and an optional SQL button. */
export function Section({
	title,
	subtitle,
	sql,
	actions,
	className,
	children,
}: {
	title: string;
	subtitle?: ReactNode;
	sql?: string[];
	actions?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	return (
		<section className={cn("mt-11 first:mt-0", className)}>
			<header className="flex items-center gap-2.5 border-b border-border pb-2.5">
				<h2 className="m-0 mr-auto text-sm font-semibold">{title}</h2>
				{actions}
				{sql?.length ? (
					<button
						type="button"
						aria-pressed={open}
						onClick={() => setOpen(!open)}
						className={cn(
							"cursor-pointer rounded-[5px] border border-border bg-transparent px-1.5 font-mono text-[11px] text-muted-foreground hover:border-input hover:text-foreground",
							open && "border-input text-foreground",
						)}
					>
						SQL
					</button>
				) : null}
			</header>
			{subtitle ? <p className="m-0 mt-2.5 text-[13px] text-muted-foreground">{subtitle}</p> : null}
			{children}
			{open && sql?.length ? <SqlPane queries={sql} open /> : null}
		</section>
	);
}

/** One large number with its change, for the figure a page is about. */
export function Metric({
	label,
	value,
	delta,
	note,
}: {
	label: string;
	value: string;
	delta?: ReactNode;
	note?: string;
}) {
	return (
		<div>
			<div className="mb-2 text-sm text-muted-foreground">{label}</div>
			<div className="flex items-baseline gap-3">
				<span className="text-6xl leading-none font-semibold tracking-tighter">{value}</span>
				{delta}
				{note ? <span className="text-sm text-muted-foreground/70">{note}</span> : null}
			</div>
		</div>
	);
}

/** A label, a value and its change on one line; stack several for a column of smaller figures. */
export function StatRow({ label, value, delta }: { label: string; value: string; delta?: ReactNode }) {
	return (
		<div className="flex items-center gap-2.5 border-b border-border py-3 first:pt-0">
			<span className="mr-auto text-sm text-muted-foreground">{label}</span>
			<b className="text-lg font-semibold tracking-tight">{value}</b>
			{delta}
		</div>
	);
}

export interface BarRow {
	label: ReactNode;
	value: number;
	/** What to print for the value; defaults to the number. */
	text?: string;
	/** A quieter figure after the value, e.g. views next to visitors. */
	secondary?: string;
	delta?: ReactNode;
	/** Makes the label a link. */
	href?: string;
}

/** Rows with a bar behind each label, scaled to the biggest value; long lists fold after `limit`. */
export function BarList({ rows, limit = 8 }: { rows: BarRow[]; limit?: number }) {
	const [all, setAll] = useState(false);
	const max = Math.max(1, ...rows.map((r) => r.value));
	return (
		<div>
			{(all ? rows : rows.slice(0, limit)).map((r, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: rows have no stable key and don't reorder
				<div key={i} className="relative flex items-center gap-3 border-b border-border py-2 text-sm">
					<span
						aria-hidden="true"
						className="absolute inset-y-[3px] left-0 rounded bg-foreground/[0.06]"
						style={{ width: `${(r.value / max) * 100}%` }}
					/>
					{r.href ? (
						<a
							href={r.href}
							className="relative min-w-0 flex-1 truncate pl-1.5 text-foreground no-underline hover:underline"
						>
							{r.label}
						</a>
					) : (
						<span className="relative min-w-0 flex-1 truncate pl-1.5">{r.label}</span>
					)}
					{r.secondary ? <span className="relative text-muted-foreground">{r.secondary}</span> : null}
					<span className="relative min-w-12 text-right font-medium">
						{r.text ?? r.value.toLocaleString()}
					</span>
					{r.delta ? <span className="relative w-14 text-right">{r.delta}</span> : null}
				</div>
			))}
			{rows.length > limit ? (
				<button
					type="button"
					onClick={() => setAll(!all)}
					className="mt-2 cursor-pointer border-0 bg-transparent p-0 pl-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
				>
					{all ? "Show fewer" : `Show all ${rows.length}`}
				</button>
			) : null}
		</div>
	);
}
