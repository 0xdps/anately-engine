/** llms.txt and llms-full.txt: the hand-written intro (llms-intro.md) plus generated docs, guides and cost. */

import { PRICES } from '../../../../packages/core/src/usage.ts';
import { DOCS } from './docs.ts';
import { read } from './facts.ts';
import { GUIDES } from './guides.ts';
import { INSTALL, REPO, SITE_URL } from './site.ts';

export function llmsTxt(): string {
  return read('apps', 'landing', 'src', 'lib', 'llms-intro.md').replace(
    /## Docs[\s\S]*$/,
    `## Docs

${DOCS.map((d) => `- [${d.title}](${SITE_URL}/docs/${d.slug}.md): ${d.summary}`).join('\n')}
- [All docs in one file](${SITE_URL}/llms-full.txt)

## Guides

${GUIDES.map((g) => `- [${g.label}](${SITE_URL}/guides/${g.slug}.md): ${g.description}`).join('\n')}

## Cost

Anately has no subscription. It runs in the user's Cloudflare account and costs Cloudflare's list prices: small sites fit Workers Free ($0); Workers Paid is $${PRICES.plan.monthly}/month and includes ${PRICES.workers.includedRequests / 1e6}M requests and ${PRICES.d1.includedRowsWritten / 1e6}M D1 rows written. Anately uses about 3 Worker requests per page view and 5 D1 row writes per event. Calculator: ${SITE_URL}/pricing/

## Source

- Repository (MIT): ${REPO}
- Changelog: ${SITE_URL}/changelog/
`,
  );
}

export function llmsFullTxt(): string {
  const summary =
    llmsTxt()
      .split('\n')
      .find((l) => l.startsWith('>'))
      ?.slice(2) ?? '';
  return `# Anately documentation\n\n> ${summary}\n\nInstall: \`${INSTALL}\`\n\n${DOCS.map((d) => `<!-- ${SITE_URL}/docs/${d.slug}/ -->\n\n${read('apps', 'landing', 'docs', d.file)}`).join('\n\n---\n\n')}`;
}
