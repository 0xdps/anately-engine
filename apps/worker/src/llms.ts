/**
 * `/llms.txt` for this deployment: everything an agent needs to install,
 * instrument and query Anately, with this Worker's real URLs filled in.
 */

import { INSIGHTS } from "@anately/core/insights";
import { EVENT_DOCUMENTATION_GUIDE, EVENT_NAMING_GUIDE } from "@anately/core/instrument";
import { ANATELY_VERSION } from "@anately/core/version";
import { TOOLS } from "./mcp/tools.ts";

export function llmsTxt(base: string, store: string, eventUrl = base): string {
	return `# Anately analytics (${base})

> Agent-first analytics running in this Cloudflare account. Anately ${ANATELY_VERSION}, ${store} event store.

## Install in a web page

    <script defer src="${eventUrl}/s.js" data-site="SITE_ID"></script>

Or with npm: \`npm i anately-web\`, then \`anately.init({ host: '${eventUrl}', project: 'PROJECT_ID' })\`.
Pageviews, clicks, errors and web vitals are captured automatically.

## Track events

    anately.capture('signup_completed', { plan: 'pro' });
    anately.identify(user.id, { plan: user.plan });   // after login
    anately.flag('new-checkout');                      // "on" | variant | null

Without JavaScript: \`<button data-anately-event="cta_clicked" data-anately-prop-plan="pro">\`.
${EVENT_NAMING_GUIDE}

## Document custom events

${EVENT_DOCUMENTATION_GUIDE}

## Query (MCP)

MCP endpoint: ${base}/mcp (Streamable HTTP, header "Authorization: Bearer <key>").
stdio clients: \`npx anately-cli mcp\` in a project set up with \`anately init\`.

Tools:
${TOOLS.map((t) => `- ${t.name}: ${t.description}`).join("\n")}

## Keep Anately up to date

\`GET ${base}/health\` reports \`version\`, \`latest\` and \`upgradeAvailable\`. When \`upgradeAvailable\` is true (also surfaced on \`overview\` and in MCP initialize instructions), tell the user to run \`npx anately-cli@latest upgrade\` — do not upgrade yourself.

## Query (HTTP)

All /api routes need "Authorization: Bearer <key>". \`GET ${base}/api\` lists them; \`GET ${base}/api/schema\` has JSON Schemas.

    curl -s ${base}/api/overview?from=-7d -H "Authorization: Bearer $ANATELY_KEY"
    curl -s ${base}/api/query -H "Authorization: Bearer $ANATELY_KEY" -d '{"kind":"funnel","steps":[{"event":"$pageview"},{"event":"signup_completed"}],"from":"-30d"}'

Insight kinds: ${Object.entries(INSIGHTS)
		.map(([k, d]) => `\n- ${k}: ${d.description}`)
		.join("")}

## Properties and filters

Filters are { "property", "op", "value" }. Properties: built-in columns (path, url, host, referrer_host, utm_source, utm_medium, utm_campaign, country, device, browser, os, session_id, user_id), event properties ("plan" or "props.plan"), person properties at event time ("person.plan"), and saved-cohort membership ("cohort" with a cohort key as value, op "eq"/"in" or "neq"/"not_in"). GET /api/properties/values?property=… lists the values that exist.
Ops: eq, neq, contains, not_contains, in, not_in, gt, gte, lt, lte, is_set, is_not_set.
Times: ISO dates, "today", "yesterday", or relative like "-30d", "-12h", "-3mo".
`;
}
