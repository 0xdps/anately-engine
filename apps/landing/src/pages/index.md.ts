import type { APIRoute } from 'astro';
import { FAQ } from '@/lib/content';
import { facts } from '@/lib/facts';
import { AGENT_PROMPT, INSTALL, SITE_URL } from '@/lib/site';
import { PRICES } from '../../../../packages/core/src/usage.ts';

/** The homepage as markdown, for agents. */
const text = `# Anately Analytics: open-source product analytics in your own Cloudflare account

Web analytics, funnels and retention, session replay, feature flags and A/B tests. Open source (MIT), deployed with one command, and ready for your coding agent. Your data never leaves your Cloudflare account.

\`\`\`sh
${INSTALL}
\`\`\`

Or paste this into your coding agent:

> ${AGENT_PROMPT}

- Live demo: ${SITE_URL}/demo/
- Docs: ${SITE_URL}/docs/
- Pricing calculator: ${SITE_URL}/pricing/

## At a glance

- MIT licensed; browser SDK ${facts.sdkKb} KB gzipped; ${facts.mcpTools} MCP tools; version ${facts.version}.
- Runs as a Worker, a D1 database and an R2 bucket in your Cloudflare account. No Anately server or account.
- Costs Cloudflare's list prices: $0 on Workers Free for small sites, $${PRICES.plan.monthly}/month on Workers Paid for most others.

## Questions

${FAQ.map(
  ([q, a]) =>
    `### ${q}\n\n${a
      .replace(/<code>(.*?)<\/code>/g, '`$1`')
      .replace(/<a href="(.*?)">(.*?)<\/a>/g, `[$2](${SITE_URL}$1)`)
      .replace(/<[^>]+>/g, '')}`,
).join('\n\n')}
`;

export const GET: APIRoute = () =>
  new Response(text, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
