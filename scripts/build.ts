/**
 * Build every artifact with esbuild, in dependency order:
 *
 *   1. packages/sdk/dist        npm SDK (ESM + .d.ts), script-tag SDK, replay recorder
 *   2. apps/dashboard/dist      app.js (React) + app.css (Tailwind)
 *   3. apps/worker/dist         worker.js with the SDK and dashboard embedded, + migrations
 *   4. packages/cli/dist        anately.js with the Worker bundle alongside it
 *
 * Run with `pnpm build`. Add `--watch`-style tooling later if you need it; a
 * full build takes about a second.
 */

import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import * as esbuild from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = (dir: string, ...parts: string[]) => join(root, dir, ...parts);
const sizes: [string, number, number][] = [];

// The dashboard upgrade banner compares Worker /health.version to the latest
// anately on npm. Those must stay in lockstep or upgrades look stuck.
{
	const cliVersion = JSON.parse(readFileSync(pkg("packages/cli", "package.json"), "utf8")).version as string;
	const versionSrc = readFileSync(pkg("packages/core", "src", "version.ts"), "utf8");
	const match = /export const ANATELY_VERSION = "([^"]+)"/.exec(versionSrc);
	if (!match || match[1] !== cliVersion) {
		throw new Error(
			`ANATELY_VERSION (${match?.[1] ?? "missing"}) must equal packages/cli version (${cliVersion}). ` +
				"Update packages/core/src/version.ts before building.",
		);
	}
}

function record(file: string): void {
	const bytes = readFileSync(file);
	sizes.push([file.replace(`${root}/`, ""), bytes.length, gzipSync(bytes).length]);
}

async function bundle(options: esbuild.BuildOptions & { outfile: string }): Promise<void> {
	await esbuild.build({ bundle: true, logLevel: "warning", legalComments: "none", ...options });
	record(options.outfile);
}

function clean(dir: string): void {
	rmSync(dir, { recursive: true, force: true });
	mkdirSync(dir, { recursive: true });
}

// 1. Browser SDK ───────────────────────────────────────────────────────────
const webDist = pkg("packages/sdk", "dist");
clean(webDist);
await bundle({
	entryPoints: [pkg("packages/sdk", "src", "index.ts")],
	outfile: join(webDist, "index.js"),
	format: "esm",
	target: "es2020",
	platform: "browser",
});
await bundle({
	entryPoints: [pkg("packages/sdk", "src", "script.ts")],
	outfile: join(webDist, "anately.js"),
	format: "iife",
	target: "es2020",
	platform: "browser",
	minify: true,
});
await bundle({
	entryPoints: [pkg("packages/sdk", "src", "replay.ts")],
	outfile: join(webDist, "replay.js"),
	format: "iife",
	target: "es2020",
	platform: "browser",
	minify: true,
});
// Type declarations for the npm package. The SDK's public types are self-contained,
// so the emitted .d.ts files never reference the private @anately/core package.
execFileSync(
	process.execPath,
	[join(root, "node_modules", "typescript", "bin", "tsc"), "-p", pkg("packages/sdk", "tsconfig.build.json")],
	{ stdio: "inherit" },
);
for (const file of ["index.d.ts", "client.d.ts", "types.d.ts"]) {
	// Declaration output keeps `.ts` specifiers; published files must point at `.js`.
	const declaration = readFileSync(join(webDist, ".types", "sdk", "src", file), "utf8").replace(
		/(from\s+'\.{1,2}\/[^']+)\.ts'/g,
		"$1.js'",
	);
	if (/^(import|export)\b[^\n]*'@anately\//m.test(declaration)) {
		throw new Error(`${file} imports a private @anately package; keep the SDK's public types self-contained.`);
	}
	writeFileSync(join(webDist, file), declaration);
}
rmSync(join(webDist, ".types"), { recursive: true, force: true });

// 2. Dashboard ─────────────────────────────────────────────────────────────
const dashDist = pkg("apps/dashboard", "dist");
clean(dashDist);
await bundle({
	entryPoints: [pkg("apps/dashboard", "src", "main.tsx")],
	outfile: join(dashDist, "app.js"),
	format: "esm",
	target: "es2022",
	platform: "browser",
	minify: true,
	define: { "process.env.NODE_ENV": '"production"' },
	// The logo is small enough to inline, so the dashboard stays two files.
	loader: { ".webp": "dataurl" },
});
// Tailwind scans the dashboard's .tsx files; src/app.css also pulls in the legacy styles.css.
execFileSync(
	pkg("apps/dashboard", "node_modules", ".bin", "tailwindcss"),
	["-i", "src/app.css", "-o", "dist/app.css", "--minify"],
	{ cwd: pkg("apps/dashboard"), stdio: ["ignore", "ignore", "inherit"] },
);
// The font is inlined as well, so the dashboard still loads nothing but its two files.
const font = readFileSync(pkg("apps/dashboard", "src", "fonts", "instrument-sans.woff2")).toString("base64");
appendFileSync(
	join(dashDist, "app.css"),
	`@font-face{font-family:"Instrument Sans";font-weight:400 700;font-display:swap;src:url(data:font/woff2;base64,${font}) format("woff2")}`,
);
record(join(dashDist, "app.css"));

// 3. Worker ────────────────────────────────────────────────────────────────
const workerDist = pkg("apps/worker", "dist");
clean(workerDist);
const assets = {
	sdk: readFileSync(join(webDist, "anately.js"), "utf8"),
	replay: readFileSync(join(webDist, "replay.js"), "utf8"),
	dashboardJs: readFileSync(join(dashDist, "app.js"), "utf8"),
	dashboardCss: readFileSync(join(dashDist, "app.css"), "utf8"),
};
await bundle({
	entryPoints: [pkg("apps/worker", "src", "index.ts")],
	outfile: join(workerDist, "worker.js"),
	format: "esm",
	target: "es2022",
	platform: "browser",
	conditions: ["workerd", "worker", "browser"],
	define: { __ANATELY_ASSETS__: JSON.stringify(assets) },
});
cpSync(pkg("apps/worker", "migrations"), join(workerDist, "migrations"), { recursive: true });

// 4. CLI ───────────────────────────────────────────────────────────────────
const cliDist = pkg("packages/cli", "dist");
clean(cliDist);
await bundle({
	entryPoints: [pkg("packages/cli", "src", "index.ts")],
	outfile: join(cliDist, "anately.js"),
	format: "esm",
	target: "node20",
	platform: "node",
	// Bundle @anately/* into the CLI so `npx anately-cli` works
	// without installing workspace packages. Wrangler stays a real dependency.
	external: ["wrangler"],
	banner: { js: "#!/usr/bin/env node" },
});
cpSync(workerDist, join(cliDist, "worker"), { recursive: true });
// The lake maintenance job (PyIceberg), run by `anately lake maintain`.
cpSync(pkg("packages/cli", "lake"), join(cliDist, "lake"), { recursive: true });

// Report ───────────────────────────────────────────────────────────────────
const width = Math.max(...sizes.map(([f]) => f.length));
for (const [file, raw, gz] of sizes) {
	console.log(
		`${file.padEnd(width)}  ${(raw / 1024).toFixed(1).padStart(7)} KB  ${(gz / 1024).toFixed(1).padStart(6)} KB gzip`,
	);
}
console.log(`built in ${process.uptime().toFixed(1)}s`);
statSync(join(cliDist, "worker", "worker.js"));
