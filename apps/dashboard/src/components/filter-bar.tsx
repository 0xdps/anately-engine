/**
 * Pickers and the filter editor for Replays and cohorts: a searchable event or property
 * chooser, a typeahead of the values that were actually seen, and property → operator →
 * values rows. State is controlled: callers hold the rows and get a new array on every edit.
 */

import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown, Filter, Layers, X } from "lucide-react";
import {
	type ComponentProps,
	type KeyboardEvent,
	type ReactElement,
	type ReactNode,
	type RefObject,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
	type CatalogEvent,
	type CatalogProperty,
	COLUMN_OPTIONS,
	loadEventDetail,
	loadEvents,
	loadPersonProperties,
	loadPropertyValues,
	type PropertyValue,
} from "../catalog.ts";
import { count } from "../format.ts";
import { scope } from "../state.ts";
import {
	coerce,
	type FilterRow,
	guessKind,
	type Kind,
	MULTI,
	NO_VALUE,
	NUMERIC,
	OPS,
	resolveKind,
	valuesOf,
} from "./filter-editor.ts";

// ── Shared pieces ──

const triggerClass = "w-full min-w-40 justify-between gap-2 font-normal";
const emptyText = "m-0 px-2.5 py-3 text-[13px] text-muted-foreground";

/** Arrow keys and Enter over a list of `size` rows; `other` handles any further key and returns true if it did. */
function useListKeys(
	size: number,
	onEnter: (index: number) => void,
	reset: unknown,
	other?: (e: KeyboardEvent) => boolean,
) {
	const [active, setActive] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new search starts at the top
	useEffect(() => setActive(0), [reset]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever the active row moves
	useEffect(() => {
		document.querySelector("[data-active-row=true]")?.scrollIntoView({ block: "nearest" });
	}, [active]);
	const onKey = (e: KeyboardEvent) => {
		const move: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
		if (e.key in move) setActive((a) => Math.max(0, Math.min(size - 1, a + move[e.key]!)));
		else if (e.key === "Enter") onEnter(active);
		else if (!other?.(e)) return;
		e.preventDefault();
	};
	return { active, setActive, onKey };
}

/** A popover with a search box on top; `children` is the list and `footer` sits below it. */
function SearchPopup({
	open,
	onOpenChange,
	trigger,
	search,
	label,
	placeholder,
	query,
	onQuery,
	onKey,
	width,
	footer,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	trigger: ReactElement;
	search: RefObject<HTMLInputElement | null>;
	label: string;
	placeholder: string;
	query: string;
	onQuery: (q: string) => void;
	onKey: (e: KeyboardEvent) => void;
	width: number;
	footer?: ReactNode;
	children: ReactNode;
}) {
	return (
		<Popover.Root open={open} onOpenChange={onOpenChange}>
			<Popover.Trigger render={trigger} />
			<Popover.Portal>
				<Popover.Positioner align="start" sideOffset={4} className="isolate z-50">
					<Popover.Popup
						initialFocus={search}
						style={{ width: `min(${width}px, calc(100vw - 24px))` }}
						className="rounded-lg border border-border bg-popover text-popover-foreground shadow-md outline-none"
					>
						<div className="border-b border-border p-2">
							<Input
								ref={search}
								type="search"
								autoComplete="off"
								placeholder={placeholder}
								aria-label={`Search ${label.toLowerCase()}`}
								value={query}
								onChange={(e) => onQuery(e.target.value)}
								onKeyDown={onKey}
							/>
						</div>
						{children}
						{footer}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

const rowClass = (active: boolean) =>
	cn(
		"w-full cursor-pointer rounded-md border-0 bg-transparent px-2.5 py-1.5 text-left text-[13.5px] text-foreground",
		active && "bg-accent",
	);

// ── Chooser: a trigger button with a searchable, grouped list ──

interface Item {
	id: string;
	label: string;
	meta?: string;
	group: string;
	description?: string;
	search: string;
}

/** What the search box leaves: matching rows, with the typed text offered when nothing has that name. */
function matchItems(items: Item[], query: string, typed?: (query: string) => Item | null): Item[] {
	const lower = query.toLowerCase();
	const rows = items.filter((i) => !lower || i.search.includes(lower));
	const extra = query && !items.some((i) => i.id.toLowerCase() === lower) ? typed?.(query) : null;
	return extra ? [extra, ...rows] : rows;
}

function ChooserRow({
	item,
	selected,
	active,
	index,
	heading,
	onHover,
	onPick,
}: {
	item: Item;
	selected: boolean;
	active: boolean;
	index: number;
	heading: boolean;
	onHover: (index: number) => void;
	onPick: (id: string) => void;
}) {
	return (
		<div>
			{heading ? (
				<div className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
					{item.group}
				</div>
			) : null}
			<button
				type="button"
				role="option"
				aria-selected={selected}
				data-active-row={active}
				onMouseEnter={() => onHover(index)}
				onClick={() => onPick(item.id)}
				className={cn(rowClass(active), "grid gap-0.5")}
			>
				<span className="flex items-center justify-between gap-3">
					<span className="truncate font-medium">{item.label}</span>
					{item.meta ? <span className="text-xs text-muted-foreground">{item.meta}</span> : null}
				</span>
				{item.description ? (
					<span className="line-clamp-1 text-xs text-muted-foreground">{item.description}</span>
				) : null}
			</button>
		</div>
	);
}

function Chooser({
	value,
	placeholder,
	label,
	items,
	typed,
	onPick,
	className,
}: {
	className?: string;
	value: string;
	placeholder: string;
	label: string;
	/** null while loading */
	items: Item[] | null;
	/** An extra row for what the person typed, when it is not in the list. */
	typed?: (query: string) => Item | null;
	onPick: (id: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const search = useRef<HTMLInputElement>(null);
	const q = query.trim();
	const shown = useMemo(() => matchItems(items ?? [], q, typed), [items, q, typed]);
	const pick = (id: string) => {
		onPick(id);
		setOpen(false);
		setQuery("");
	};
	const keys = useListKeys(shown.length, (i) => shown[i] && pick(shown[i].id), q);
	return (
		<SearchPopup
			open={open}
			onOpenChange={setOpen}
			search={search}
			label={label}
			placeholder={`Search ${label.toLowerCase()}…`}
			query={query}
			onQuery={setQuery}
			onKey={keys.onKey}
			width={420}
			trigger={
				<Button variant="outline" aria-label={label} className={cn(triggerClass, className)}>
					<span className={cn("truncate", !value && "text-muted-foreground")}>{value || placeholder}</span>
					<ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
				</Button>
			}
		>
			<div role="listbox" aria-label={label} className="max-h-72 overflow-y-auto p-1">
				{items === null ? <p className={emptyText}>Loading…</p> : null}
				{items && shown.length === 0 ? <p className={emptyText}>Nothing matches.</p> : null}
				{shown.map((r, i) => (
					<ChooserRow
						key={`${r.group}:${r.id}`}
						item={r}
						index={i}
						selected={r.id === value}
						active={i === keys.active}
						heading={i === 0 || shown[i - 1]!.group !== r.group}
						onHover={keys.setActive}
						onPick={pick}
					/>
				))}
			</div>
		</SearchPopup>
	);
}

// ── Event picker ──

const typedEvent = (q: string): Item => ({ id: q, label: `Use “${q}”`, meta: "new", group: "Custom", search: q });

export function EventPicker({
	value,
	onChange,
	placeholder = "Select an event",
	label = "Event",
	project,
}: {
	value: string;
	onChange: (event: string) => void;
	placeholder?: string;
	label?: string;
	project?: string;
}) {
	const key = project ?? scope().project;
	const [items, setItems] = useState<Item[] | null>(null);
	useEffect(() => {
		let live = true;
		loadEvents(key).then((events) => live && setItems(eventItems(events)));
		return () => {
			live = false;
		};
	}, [key]);
	return (
		<Chooser
			value={value}
			placeholder={placeholder}
			label={label}
			items={items}
			typed={typedEvent}
			onPick={onChange}
		/>
	);
}

function eventItems(events: CatalogEvent[]): Item[] {
	const row = (e: CatalogEvent): Item => ({
		id: e.event,
		label: e.event,
		meta: count(e.count),
		group: e.system ? "Built-in" : "Your events",
		description: e.description,
		search: `${e.event} ${e.description}`.toLowerCase(),
	});
	return [...events.filter((e) => !e.system), ...events.filter((e) => e.system)].map(row);
}

// ── Property picker ──

const COHORT_DOC =
	"People in (or not in) a saved cohort. Pick the cohorts as values; define cohorts on the People tab.";

const propItem = (p: CatalogProperty, group: string): Item => ({
	id: p.name,
	label: p.name,
	meta: p.types[0] ?? "",
	group,
	description: p.description || p.examples.slice(0, 3).join(", "),
	search: `${p.name} ${p.description} ${p.examples.join(" ")}`.toLowerCase(),
});

const COHORT_ITEM: Item = {
	id: "cohort",
	label: "Cohort",
	meta: "in / not in",
	group: "Cohorts",
	description: COHORT_DOC,
	search: "cohort segment",
};

const columnItem = (c: (typeof COLUMN_OPTIONS)[number]): Item => ({
	id: c.name,
	label: c.name,
	meta: c.group,
	group: "Built-in columns",
	description: c.description,
	search: `${c.name} ${c.description} ${c.group}`.toLowerCase(),
});

interface PropertyScope {
	event?: string;
	cohorts?: boolean;
	personOnly?: boolean;
	/** Include the built-in columns (default). Off when the property will be summed or averaged. */
	columns?: boolean;
}

function propertyItems(eventProps: CatalogProperty[], personProps: CatalogProperty[], o: PropertyScope): Item[] {
	return [
		...(o.cohorts ? [COHORT_ITEM] : []),
		...eventProps.map((p) => propItem(p, o.event ? `On ${o.event}` : "Event properties")),
		...personProps.map((p) => propItem(p, "Person properties")),
		...(o.personOnly || o.columns === false ? [] : COLUMN_OPTIONS.map(columnItem)),
	];
}

/** Free-typed property names; in cohort definitions they are person properties. */
function typedProperty(prefix: string) {
	return (q: string): Item => {
		const id = prefix && !q.startsWith(prefix) ? `${prefix}${q}` : q;
		const label = id.startsWith("person.") ? `Person property “${id}”` : `Use “${id}”`;
		return { id, label, meta: "custom", group: "Custom", search: q };
	};
}

export function PropertyPicker({
	value,
	onChange,
	event,
	project,
	cohorts,
	personOnly,
	columns,
	className,
}: {
	className?: string;
	columns?: boolean;
	value: string;
	onChange: (property: string) => void;
	event?: string;
	project?: string;
	cohorts?: boolean;
	/** Only person properties, as in cohort definitions. */
	personOnly?: boolean;
}) {
	const key = project ?? scope().project;
	const [items, setItems] = useState<Item[] | null>(null);
	useEffect(() => {
		let live = true;
		const forEvent =
			!personOnly && event ? loadEventDetail(event, key).then((d) => d.properties) : Promise.resolve([]);
		Promise.all([forEvent, loadPersonProperties(key)]).then(
			([eventProps, personProps]) =>
				live && setItems(propertyItems(eventProps, personProps, { event, cohorts, personOnly, columns })),
		);
		return () => {
			live = false;
		};
	}, [key, event, cohorts, personOnly, columns]);
	const typed = useMemo(() => typedProperty(personOnly ? "person." : ""), [personOnly]);
	return (
		<Chooser
			value={value}
			placeholder={personOnly ? "Person property" : "Property"}
			label="Filter property"
			className={className}
			items={items}
			typed={typed}
			onPick={onChange}
		/>
	);
}

// ── Value input ──

interface ValueRowData {
	value: string;
	label: string;
	meta: string;
}

const peopleText = (n: number | null) => (n == null ? "" : `${count(n)} ${n === 1 ? "person" : "people"}`);

/** Chosen values first (so they can be unticked), then what was seen, then the typed text as a new value. */
function valueRows(
	values: string[],
	seen: PropertyValue[],
	labels: Record<string, string>,
	query: string,
	property: string,
): ValueRowData[] {
	const lower = query.toLowerCase();
	const matches = (...texts: string[]) => !lower || texts.some((t) => t.toLowerCase().includes(lower));
	const out = new Map<string, ValueRowData>();
	const add = (value: string, label: string, meta: string) =>
		out.has(value) || out.set(value, { value, label, meta });
	for (const v of values) if (matches(v, labels[v] ?? "")) add(v, labels[v] ?? v, "");
	for (const s of seen) if (matches(s.value, s.label)) add(s.value, s.label, peopleText(s.people));
	const rows = [...out.values()];
	return query && !out.has(query) && property !== "cohort"
		? [{ value: query, label: `Add “${query}”`, meta: "new" }, ...rows]
		: rows;
}

const withLabels = (list: PropertyValue[]) => (l: Record<string, string>) => ({
	...l,
	...Object.fromEntries(list.map((v) => [v.value, v.label])),
});

/** Values seen for a property while the list is open, and a value → display name map (cohort names). */
function useSeenValues(
	open: boolean,
	property: string,
	event: string | undefined,
	project: string | undefined,
	query: string,
	chosen: number,
) {
	const [seen, setSeen] = useState<PropertyValue[]>([]);
	const [loading, setLoading] = useState(false);
	const [labels, setLabels] = useState<Record<string, string>>({});
	useEffect(() => {
		if (property !== "cohort" || !chosen) return;
		loadPropertyValues("cohort", { project }).then((list) => setLabels(withLabels(list)));
	}, [property, project, chosen]);
	useEffect(() => {
		if (!open || !property) return;
		let live = true;
		setLoading(true);
		const timer = setTimeout(() => {
			loadPropertyValues(property, { event, project, query }).then((list) => {
				if (!live) return;
				setSeen(list);
				setLoading(false);
				setLabels(withLabels(list));
			});
		}, 150);
		return () => {
			live = false;
			clearTimeout(timer);
		};
	}, [open, property, event, project, query]);
	return { seen, loading, labels };
}

function ValueTrigger({
	property,
	values,
	labels,
	className,
	...rest
}: { property: string; values: string[]; labels: Record<string, string> } & ComponentProps<typeof Button>) {
	return (
		<Button
			{...rest}
			variant="outline"
			aria-label="Filter value"
			disabled={!property}
			className={cn(triggerClass, "h-auto min-h-8 flex-wrap justify-start py-1", className)}
		>
			{values.map((v) => (
				<span key={v} className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs">
					{labels[v] ?? v}
				</span>
			))}
			{values.length ? null : (
				<span className="text-muted-foreground">{property ? "Select values" : "Pick a property first"}</span>
			)}
			<ChevronDown className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
		</Button>
	);
}

function ValueRow({
	row,
	on,
	multiple,
	active,
	index,
	onHover,
	onChoose,
}: {
	row: ValueRowData;
	on: boolean;
	multiple: boolean;
	active: boolean;
	index: number;
	onHover: (i: number) => void;
	onChoose: (value: string) => void;
}) {
	return (
		<button
			type="button"
			role="option"
			aria-selected={on}
			data-active-row={active}
			onMouseEnter={() => onHover(index)}
			onClick={() => onChoose(row.value)}
			className={cn(rowClass(active), "flex items-center gap-2")}
		>
			{multiple ? (
				<span className="grid size-4 place-items-center rounded-sm border border-input">
					{on ? <Check className="size-3" /> : null}
				</span>
			) : null}
			<span className="flex-1 truncate">{row.label}</span>
			{row.meta ? <span className="text-xs text-muted-foreground">{row.meta}</span> : null}
		</button>
	);
}

function ValueInput({
	property,
	values,
	multiple,
	onChange,
	event,
	project,
	className,
}: {
	className?: string;
	property: string;
	values: string[];
	/** Tick several values (is / is not); false picks one (contains). */
	multiple: boolean;
	onChange: (values: string[]) => void;
	event?: string;
	project?: string;
}) {
	const key = project ?? scope().project;
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const search = useRef<HTMLInputElement>(null);
	const { seen, loading, labels } = useSeenValues(open, property, event, key, query, values.length);
	const q = query.trim();
	const rows = useMemo(() => valueRows(values, seen, labels, q, property), [values, seen, labels, q, property]);
	const close = () => {
		setOpen(false);
		setQuery("");
	};
	const choose = (value: string) => {
		if (!multiple) {
			onChange([value]);
			return close();
		}
		onChange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value]);
		setQuery("");
	};
	const keys = useListKeys(
		rows.length,
		(i) => (rows[i] ? choose(rows[i].value) : setOpen(false)),
		q,
		(e) => {
			if (e.key !== "Backspace" || !multiple || query || !values.length) return false;
			onChange(values.slice(0, -1));
			return true;
		},
	);
	const none =
		property === "cohort"
			? "No saved cohorts yet. Create one on the People tab."
			: "No values seen in the last 30 days. Type one to add it.";
	return (
		<SearchPopup
			open={open}
			onOpenChange={setOpen}
			search={search}
			label="values"
			placeholder={multiple ? "Search or type values…" : "Search or type a value…"}
			query={query}
			onQuery={setQuery}
			onKey={keys.onKey}
			width={380}
			trigger={<ValueTrigger property={property} values={values} labels={labels} className={className} />}
			footer={
				<div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
					<span>{multiple ? `${values.length} selected · matches any` : "Enter to use the typed value"}</span>
					{multiple ? (
						<Button size="sm" onClick={close}>
							Done
						</Button>
					) : null}
				</div>
			}
		>
			<div role="listbox" aria-multiselectable={multiple} className="max-h-64 overflow-y-auto p-1">
				{rows.length === 0 ? <p className={emptyText}>{loading ? "Loading values…" : none}</p> : null}
				{rows.map((r, i) => (
					<ValueRow
						key={r.value}
						row={r}
						index={i}
						on={values.includes(r.value)}
						multiple={multiple}
						active={i === keys.active}
						onHover={keys.setActive}
						onChoose={choose}
					/>
				))}
			</div>
		</SearchPopup>
	);
}

// ── Filter editor ──

function useKind(f: FilterRow, event: string | undefined, project: string | undefined): Kind {
	const [kind, setKind] = useState<Kind>(() => guessKind(f));
	useEffect(() => {
		let live = true;
		resolveKind(f.property, event, project).then((k) => live && setKind(k));
		return () => {
			live = false;
		};
	}, [f.property, event, project]);
	return kind;
}

/** A row with its operator changed: "is set" drops the value, and leaving is / is not keeps one value. */
function withOp(f: FilterRow, from: string, next: string): FilterRow {
	const out: FilterRow = { ...f, op: next };
	if (NO_VALUE.has(next)) delete out.value;
	else if (MULTI.has(from) && !MULTI.has(next)) out.value = valuesOf(f)[0] ?? "";
	return out;
}

interface RowScope {
	event?: string;
	project?: string;
	cohorts?: boolean;
	personOnly?: boolean;
}

function RowValue({
	f,
	op,
	kind,
	onChange,
	scope: o,
}: {
	f: FilterRow;
	op: string;
	kind: Kind;
	onChange: (next: FilterRow) => void;
	scope: RowScope;
}) {
	if (NO_VALUE.has(op)) return null;
	if (NUMERIC.has(op))
		return (
			<Input
				type="number"
				step="any"
				placeholder="Number"
				aria-label="Filter value"
				className="w-28"
				value={valuesOf(f)[0] ?? ""}
				onChange={(e) => onChange({ ...f, value: e.target.value === "" ? "" : Number(e.target.value) })}
			/>
		);
	return (
		<ValueInput
			property={f.property}
			event={o.personOnly ? undefined : o.event}
			project={o.project}
			className="w-72"
			values={valuesOf(f)}
			multiple={MULTI.has(op)}
			onChange={(values) => {
				const typed = values.map((v) => coerce(v, kind)) as (string | number)[];
				onChange({ ...f, value: typed.length > 1 ? typed : (typed[0] ?? "") });
			}}
		/>
	);
}

function Row({
	f,
	index,
	onChange,
	onRemove,
	scope: o,
}: {
	f: FilterRow;
	index: number;
	onChange: (next: FilterRow) => void;
	onRemove: () => void;
	scope: RowScope;
}) {
	const kind = useKind(f, o.personOnly ? undefined : o.event, o.project);
	const ops = OPS[kind];
	const op = ops.some(([v]) => v === (f.op ?? "eq")) ? (f.op ?? "eq") : "eq";
	return (
		<div className="flex flex-wrap items-center gap-2">
			<span className="w-10 text-xs text-muted-foreground">{index === 0 ? "where" : "and"}</span>
			<PropertyPicker
				value={f.property}
				event={o.event}
				project={o.project}
				cohorts={o.cohorts}
				personOnly={o.personOnly}
				className="w-60"
				onChange={(property) => property !== f.property && onChange({ property, op: "eq", value: "" })}
			/>
			<select
				aria-label="Operator"
				value={op}
				onChange={(e) => onChange(withOp(f, op, e.target.value))}
				className="h-8 rounded-lg border border-input bg-transparent px-2 py-0 text-[13px] leading-none"
			>
				{ops.map(([v, l]) => (
					<option key={v} value={v}>
						{l}
					</option>
				))}
			</select>
			<RowValue f={f} op={op} kind={kind} onChange={onChange} scope={o} />
			<Button variant="ghost" size="icon-sm" aria-label="Remove filter" title="Remove filter" onClick={onRemove}>
				<X />
			</Button>
		</div>
	);
}

/** Editable list of filters. `filters` is controlled; every edit calls `onChange` with a new array. */
export function FilterEditor({
	filters,
	onChange,
	event,
	project,
	cohorts,
	personOnly,
}: {
	filters: FilterRow[];
	onChange: (next: FilterRow[]) => void;
	event?: string;
	project?: string;
	cohorts?: boolean;
	personOnly?: boolean;
}): ReactNode {
	const o: RowScope = { event, project: project ?? scope().project, cohorts, personOnly };
	return (
		<div className="grid gap-2">
			{filters.map((f, i) => (
				<Row
					// biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity of their own
					key={i}
					f={f}
					index={i}
					scope={o}
					onChange={(next) => onChange(filters.map((x, j) => (j === i ? next : x)))}
					onRemove={() => onChange(filters.filter((_, j) => j !== i))}
				/>
			))}
			<div className="flex gap-3">
				<Button
					variant="ghost"
					size="sm"
					onClick={() => onChange([...filters, { property: "", op: "eq", value: "" }])}
				>
					<Filter />
					{personOnly ? "Person property" : "Filter"}
				</Button>
				{cohorts ? (
					<Button
						variant="ghost"
						size="sm"
						onClick={() => onChange([...filters, { property: "cohort", op: "eq", value: "" }])}
					>
						<Layers />
						Cohort
					</Button>
				) : null}
			</div>
		</div>
	);
}
