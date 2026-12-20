/**
 * Site-wide settings. SITE_URL comes from the build environment, the same value astro.config.mjs uses for `site`.
 * Canonical links, the sitemap, Open Graph tags and llms.txt all follow it.
 */

export const SITE_URL = (process.env.SITE_URL || "http://localhost:4321").replace(/\/$/, "");
export const REPO = "https://github.com/0xdps/anately-engine";
/** Links to files in the repository, e.g. `${BLOB}/CONTRIBUTING.md`. */
export const BLOB = `${REPO}/blob/trunk`;
export const INSTALL = "npx anately-cli init";
/** Cloudflare's one-click deploy of the whole repository (see wrangler.jsonc at the root). */
export const DEPLOY_URL = `https://deploy.workers.cloudflare.com/?url=${REPO}`;
export const AGENT_PROMPT =
	"Add Anately analytics to this project: run `npx anately-cli init`, track signups and purchases, then show me today's visitors.";

/**
 * Anately measuring its own site: set ANATELY_HOST to your Worker URL to turn it on.
 * Every page then loads the SDK in cookieless mode and records every visit for session
 * replay, storing nothing on the device; the copy buttons send events. Empty string removes it.
 */
export const ANATELY_HOST = "";
export const ANATELY_PROJECT = "anately-site";

export const NAV = [
	{ label: "Demo", href: "/demo/" },
	{ label: "Docs", href: "/docs/" },
	{ label: "Guides", href: "/guides/" },
	{ label: "Pricing", href: "/pricing/" },
];

export const FOOTER: { title: string; links: { label: string; href: string }[] }[] = [
	{
		title: "Product",
		links: [
			{ label: "Live demo", href: "/demo/" },
			{ label: "Pricing calculator", href: "/pricing/" },
			{ label: "Changelog", href: "/changelog/" },
			{ label: "Roadmap", href: `${BLOB}/ROADMAP.md` },
		],
	},
	{
		title: "Docs",
		links: [
			{ label: "Getting started", href: "/docs/getting-started/" },
			{ label: "Browser SDK", href: "/docs/sdk/" },
			{ label: "Agents: MCP, CLI, HTTP", href: "/docs/agents/" },
			{ label: "Queries", href: "/docs/queries/" },
			{ label: "Flags and experiments", href: "/docs/experiments/" },
			{ label: "Privacy", href: "/docs/privacy/" },
		],
	},
	{
		title: "Open source",
		links: [
			{ label: "GitHub", href: REPO },
			{ label: "Contributing", href: `${BLOB}/CONTRIBUTING.md` },
			{ label: "Security", href: `${BLOB}/SECURITY.md` },
			{ label: "llms.txt", href: "/llms.txt" },
		],
	},
];
