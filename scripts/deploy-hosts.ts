/**
 * The public hostnames of the maintainer's own deployment, taken from the environment so no
 * domain lives in the code. Used by `just worker-deploy` and .github/workflows/deploy-worker.yml.
 *
 *   ANATELY_DOMAIN        example.com                 serves manage.<domain> and event.<domain>
 *   ANATELY_MANAGE_HOST   dashboard.example.com       optional: replaces manage.<domain>
 *   ANATELY_EVENT_HOST    hits.example.com            optional: replaces event.<domain>
 *
 *   node scripts/deploy-hosts.ts        # the extra `wrangler deploy` flags, empty when nothing is set
 *   node scripts/deploy-hosts.ts url    # the dashboard's URL, empty when nothing is set
 */

import { fileURLToPath } from "node:url";

type Env = Record<string, string | undefined>;

const HOSTNAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

function host(value: string | undefined, name: string): string | undefined {
	const v = value?.trim().toLowerCase();
	if (!v) return undefined;
	if (!HOSTNAME.test(v)) throw new Error(`${name} must be a bare hostname such as example.com, got "${value}"`);
	return v;
}

export function hosts(env: Env): { manage?: string; event?: string } {
	const domain = host(env.ANATELY_DOMAIN, "ANATELY_DOMAIN");
	return {
		manage: host(env.ANATELY_MANAGE_HOST, "ANATELY_MANAGE_HOST") ?? (domain && `manage.${domain}`),
		event: host(env.ANATELY_EVENT_HOST, "ANATELY_EVENT_HOST") ?? (domain && `event.${domain}`),
	};
}

/** Custom domains for the Worker, and the public URLs it puts in links and install snippets. */
export function deployFlags(env: Env): string[] {
	const { manage, event } = hosts(env);
	return [
		...(manage ? ["--domain", manage, "--var", `ANATELY_PUBLIC_URL:https://${manage}`] : []),
		...(event ? ["--domain", event, "--var", `ANATELY_EVENT_URL:https://${event}`] : []),
	];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const { manage } = hosts(process.env);
	console.log(process.argv[2] === "url" ? (manage ? `https://${manage}` : "") : deployFlags(process.env).join(" "));
}
