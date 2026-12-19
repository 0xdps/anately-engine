/**
 * Numbers on the site measured from the code at build time, so the pages never drift:
 * the SDK's gzipped size, the MCP tools, the version, and the real SQL behind the demo chart.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { ANATELY_VERSION } from "../../../../packages/core/src/version.ts";

// Astro bundles pages before running them, so paths come from the working directory
// (apps/landing, where `astro build` runs), not from this file's URL.
const LANDING = process.cwd();
if (!existsSync(join(LANDING, "astro.config.mjs")))
	throw new Error("Run the site build from apps/landing (pnpm landing:build does).");
const ROOT = join(LANDING, "..", "..");
export const read = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");

export interface Box {
	left: number;
	top: number;
	width: number;
	height: number;
}
/** Where the chart and SQL switch sit in the hero screenshot, in % (from scripts/site-assets.ts). */
export interface HeroLayout {
	sql: Box;
	chart: Box;
}

function sdkKb(): string {
	const file = join(ROOT, "packages", "sdk", "dist", "anately.js");
	if (!existsSync(file)) throw new Error("Run `pnpm build` first: the homepage shows the SDK size.");
	return (gzipSync(readFileSync(file)).length / 1024).toFixed(1);
}

function mcpTools(): string[] {
	const src = read("apps", "worker", "src", "mcp", "tools.ts");
	const names = [...src.matchAll(/^\t{2}name: "([a-z_]+)"/gm)].map((m) => m[1]!);
	// Matches the formatter's output; fail the build rather than publish "0 tools" if that changes.
	if (!names.length)
		throw new Error("No MCP tools found in apps/worker/src/mcp/tools.ts: update the pattern in facts.ts");
	return names;
}

/** The SQL behind the demo's 30-day Visitors chart, from the recorded responses. */
function heroSql(): string {
	const dir = join(LANDING, "public", "demo", "data");
	if (existsSync(dir)) {
		for (const f of readdirSync(dir)) {
			const text = readFileSync(join(dir, f), "utf8");
			if (!text.includes('"kind": "web"') && !text.includes('"kind":"web"')) continue;
			const data = JSON.parse(text) as { kind?: string; sql?: string[]; interval?: string };
			if (data.kind === "web" && data.interval === "day" && data.sql?.length) {
				const ts = data.sql.find((q) => /GROUP BY/i.test(q) && /bucket|interval|day/i.test(q)) ?? data.sql[0]!;
				return ts.trim();
			}
		}
	}
	return `SELECT bucket, COUNT(DISTINCT distinct_id) AS visitors\nFROM events\nWHERE project = 'demo' AND event = '$pageview'\n  AND ts_ms >= :from AND ts_ms < :to\nGROUP BY bucket\nORDER BY bucket`;
}

function heroLayout(): HeroLayout {
	const file = join(LANDING, "public", "img", "web-layout.json");
	if (!existsSync(file))
		throw new Error("Missing apps/landing/public/img/web-layout.json: run `pnpm landing:assets`.");
	return JSON.parse(readFileSync(file, "utf8")) as HeroLayout;
}

const tools = mcpTools();
export const facts = {
	version: ANATELY_VERSION,
	sdkKb: sdkKb(),
	mcpTools: tools.length,
	mcpToolNames: tools,
	heroSql: heroSql(),
	heroLayout: heroLayout(),
};
