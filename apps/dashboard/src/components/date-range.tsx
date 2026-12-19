/**
 * The date range control in the top bar: presets, a custom range, and the
 * "compare to previous period" switch. The range lives in the URL (`from`,
 * `to`) so every view stays a shareable link.
 */

import { DAY_MS, resolveRange } from "@anately/core/time";
import { Popover } from "@base-ui/react/popover";
import { Calendar, Check, ChevronDown } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { go, prefs, type Route } from "../state.ts";

const PRESETS: { from: string; to?: string; label: string; short: string }[] = [
	{ from: "today", label: "Today", short: "Today" },
	{ from: "yesterday", to: "today", label: "Yesterday", short: "Yesterday" },
	{ from: "-24h", label: "Last 24 hours", short: "24h" },
	{ from: "-7d", label: "Last 7 days", short: "7d" },
	{ from: "-14d", label: "Last 14 days", short: "14d" },
	{ from: "-30d", label: "Last 30 days", short: "30d" },
	{ from: "-90d", label: "Last 90 days", short: "90d" },
	{ from: "-12mo", label: "Last 12 months", short: "12mo" },
];

const UNITS: Record<string, [string, string]> = {
	m: ["minute", "minutes"],
	h: ["hour", "hours"],
	d: ["day", "days"],
	w: ["week", "weeks"],
	mo: ["month", "months"],
	y: ["year", "years"],
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const day = (ms: number) => {
	const d = new Date(ms);
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** "-14d" → "Last 14 days"; ISO pairs → "1 Oct – 15 Oct". */
export function rangeLabel(from: string, to?: string | null): string {
	const preset = PRESETS.find((p) => p.from === from && (p.to ?? null) === (to ?? null));
	if (preset) return preset.label;
	const m = /^-(\d+)(mo|m|h|d|w|y)$/.exec(from);
	if (m && !to) {
		const n = Number(m[1]);
		const [one, many] = UNITS[m[2]!]!;
		return n === 1 ? `Last ${one}` : `Last ${n} ${many}`;
	}
	try {
		const r = resolveRange(from, to ?? undefined);
		const end = to ? r.to - 1 : r.to;
		return day(r.from) === day(end) ? day(r.from) : `${day(r.from)} – ${day(end)}`;
	} catch {
		return to ? `${from} – ${to}` : `Since ${from}`;
	}
}

/** The equally long period immediately before the current one, as ISO timestamps. */
export function previousRange(from: string, to?: string | null): { from: string; to: string } | null {
	try {
		const r = resolveRange(from, to ?? undefined);
		return {
			from: new Date(r.from - (r.to - r.from)).toISOString(),
			to: new Date(r.from).toISOString(),
		};
	} catch {
		return null;
	}
}

/** Number of whole days in the range (at least 1), for APIs that take `days`. */
export function rangeDays(from: string, to?: string | null): number {
	try {
		const r = resolveRange(from, to ?? undefined);
		return Math.max(1, Math.ceil((r.to - r.from) / DAY_MS));
	} catch {
		return 30;
	}
}

/** The date range in the top bar: presets, a custom range and the compare switch. The range lives in the URL. */
export function DateRange({ route, onCompareChange }: { route: Route; onCompareChange: () => void }) {
	const from = route.params.get("from") ?? "-30d";
	const to = route.params.get("to");
	const target = [route.page, ...route.rest].join("/");
	const [open, setOpen] = useState(false);
	let start = "";
	let end = "";
	try {
		const r = resolveRange(from, to ?? undefined);
		start = isoDay(r.from);
		end = isoDay(to ? r.to - 1 : r.to);
	} catch {
		// leave empty
	}
	const pick = (range: { from: string; to?: string | null }) => {
		setOpen(false);
		go(target, { from: range.from, to: range.to ?? null });
	};
	const submit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const data = new FormData(e.currentTarget);
		const first = String(data.get("from") ?? "");
		if (!first) return;
		const last = String(data.get("to") || isoDay(Date.now()));
		pick({ from: first, to: isoDay(Date.parse(last) + DAY_MS) });
	};
	return (
		<Popover.Root open={open} onOpenChange={setOpen}>
			<Popover.Trigger
				render={
					<Button variant="outline" aria-label="Date range" className="gap-2 font-medium">
						<Calendar className="size-4 text-muted-foreground" />
						{rangeLabel(from, to)}
						{prefs.compare ? (
							<span
								className="size-1.5 rounded-full bg-muted-foreground"
								title="Comparing to the previous period"
							/>
						) : null}
						<ChevronDown className="size-3.5 text-muted-foreground" />
					</Button>
				}
			/>
			<Popover.Portal>
				<Popover.Positioner align="end" sideOffset={6} className="isolate z-50">
					<Popover.Popup className="grid w-[470px] max-w-[calc(100vw-24px)] grid-cols-[170px_1fr] rounded-lg border border-border bg-popover text-popover-foreground shadow-md outline-none">
						<div
							role="listbox"
							aria-label="Presets"
							className="grid content-start gap-px border-r border-border p-1.5"
						>
							{PRESETS.map((p) => {
								const selected = p.from === from && (p.to ?? null) === (to ?? null);
								return (
									<button
										key={p.label}
										type="button"
										role="option"
										aria-selected={selected}
										onClick={() => pick(p)}
										className={cn(
											"flex cursor-pointer items-center justify-between rounded-md border-0 bg-transparent px-2.5 py-1.5 text-left text-[13.5px] text-foreground hover:bg-accent",
											selected && "font-semibold",
										)}
									>
										{p.label}
										{selected ? <Check className="size-3.5" /> : null}
									</button>
								);
							})}
						</div>
						<div className="grid content-start gap-4 p-3.5">
							<form onSubmit={submit} className="grid gap-2.5">
								<div className="text-xs font-semibold text-muted-foreground">Custom range</div>
								<div className="grid gap-1 text-[13px]">
									<label htmlFor="date-from">From</label>
									<Input
										type="date"
										id="date-from"
										name="from"
										defaultValue={start}
										max={isoDay(Date.now())}
										aria-label="Start date"
									/>
								</div>
								<div className="grid gap-1 text-[13px]">
									<label htmlFor="date-to">To (inclusive)</label>
									<Input
										type="date"
										id="date-to"
										name="to"
										defaultValue={end}
										max={isoDay(Date.now())}
										aria-label="End date"
									/>
								</div>
								<Button type="submit" size="sm">
									Apply
								</Button>
							</form>
							{/* biome-ignore lint/a11y/noLabelWithoutControl: the Switch renders the control inside */}
							<label className="flex cursor-pointer items-center gap-2 border-t border-border pt-3 text-[13px]">
								<Switch
									checked={prefs.compare}
									onCheckedChange={(v) => {
										prefs.compare = v;
										setOpen(false);
										onCompareChange();
									}}
								/>
								Compare to previous period
							</label>
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
