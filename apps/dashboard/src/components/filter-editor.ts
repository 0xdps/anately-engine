/**
 * Amplitude-style "where" clauses: property → operator → values. The property
 * picker lists event, person and built-in properties (and cohorts where
 * allowed); operators follow the property's type; values come from a
 * typeahead of what has actually been seen. Shared by Insights and cohorts.
 */

import { COLUMN_OPTIONS, loadEventDetail, loadPersonProperties } from "../catalog.ts";

export interface FilterRow {
	property: string;
	op?: string;
	value?: string | number | boolean | (string | number)[];
}

export type Kind = "cohort" | "string" | "number" | "boolean";

export const OPS: Record<Kind, [string, string][]> = {
	cohort: [
		["eq", "is in"],
		["neq", "is not in"],
	],
	string: [
		["eq", "is"],
		["neq", "is not"],
		["contains", "contains"],
		["not_contains", "does not contain"],
		["is_set", "is set"],
		["is_not_set", "is not set"],
	],
	number: [
		["eq", "="],
		["neq", "≠"],
		["gt", ">"],
		["gte", "≥"],
		["lt", "<"],
		["lte", "≤"],
		["is_set", "is set"],
		["is_not_set", "is not set"],
	],
	boolean: [
		["eq", "is"],
		["neq", "is not"],
		["is_set", "is set"],
		["is_not_set", "is not set"],
	],
};

export const NO_VALUE = new Set(["is_set", "is_not_set"]);
export const MULTI = new Set(["eq", "neq"]);
export const NUMERIC = new Set(["gt", "gte", "lt", "lte"]);
const COLUMNS = new Set(COLUMN_OPTIONS.map((c) => c.name));

/** Best guess before the catalog loads, so the row renders immediately. */
export function guessKind(f: FilterRow): Kind {
	if (f.property === "cohort") return "cohort";
	const first = Array.isArray(f.value) ? f.value[0] : f.value;
	if (typeof first === "number" || NUMERIC.has(f.op ?? "")) return "number";
	if (typeof first === "boolean") return "boolean";
	return "string";
}

export async function resolveKind(
	property: string,
	event: string | undefined,
	project: string | undefined,
): Promise<Kind> {
	if (property === "cohort") return "cohort";
	if (!property || COLUMNS.has(property)) return "string";
	const props = property.startsWith("person.")
		? await loadPersonProperties(project)
		: event
			? (await loadEventDetail(event, project)).properties
			: [];
	const name = property.startsWith("props.") ? property.slice(6) : property;
	const types = props.find((p) => p.name === name)?.types ?? [];
	if (types.length && types.every((t) => t === "number" || t === "null")) return "number";
	if (types.length && types.every((t) => t === "boolean" || t === "null")) return "boolean";
	return "string";
}

export function coerce(raw: string, kind: Kind): string | number | boolean {
	if (kind === "number" && /^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
	if (kind === "boolean" && (raw === "true" || raw === "false")) return raw === "true";
	return raw;
}

export const valuesOf = (f: FilterRow): string[] =>
	f.value === undefined || f.value === null || f.value === ""
		? []
		: (Array.isArray(f.value) ? f.value : [f.value]).map(String);

/** Drop incomplete filters and turn multi-value is / is not into in / not_in before sending to the API. */
export function cleanFilters(filters: FilterRow[] | undefined): FilterRow[] | undefined {
	if (!filters?.length) return undefined;
	const out: FilterRow[] = [];
	for (const f of filters) {
		const property = f.property?.trim();
		if (!property) continue;
		const op = f.op && f.op !== "eq" ? f.op : undefined;
		if (op && NO_VALUE.has(op)) {
			out.push({ property, op });
			continue;
		}
		const list = (Array.isArray(f.value) ? f.value : [f.value]).filter(
			(v) => v !== undefined && v !== null && v !== "",
		) as (string | number | boolean)[];
		if (list.length === 0) continue;
		if (list.length > 1 && (op === undefined || op === "neq")) {
			out.push({
				property,
				op: op === "neq" ? "not_in" : "in",
				value: list.map((v) => (typeof v === "boolean" ? String(v) : v)),
			});
			continue;
		}
		const value = list[0]!;
		out.push(op ? { property, op, value } : { property, value });
	}
	return out.length ? out : undefined;
}
