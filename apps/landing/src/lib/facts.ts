/**
 * Numbers on the site measured from the code at build time, so the pages never drift:
 * the SDK's gzipped size, the MCP tools, the version, and the real SQL behind the demo chart.
 */

import { existsSync, readFileSync } from "node:fs";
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

const tools = mcpTools();
export const facts = {
	version: ANATELY_VERSION,
	sdkKb: sdkKb(),
	mcpTools: tools.length,
	mcpToolNames: tools,
};
