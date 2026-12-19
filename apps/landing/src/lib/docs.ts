/** The docs (rendered from the repository's docs/*.md) and the markdown renderer they share with guides. */

import { Marked, type Tokens } from 'marked';
import { BLOB } from './site.ts';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export interface Doc {
  slug: string;
  file: string;
  title: string;
  summary: string;
}

/** Docs, in reading order. */
export const DOCS: Doc[] = [
  {
    slug: 'getting-started',
    file: 'getting-started.md',
    title: 'Getting started',
    summary: 'Install, frameworks, custom domains, EU data, upgrading.',
  },
  {
    slug: 'sdk',
    file: 'sdk.md',
    title: 'Browser SDK',
    summary: 'init, capture, identify, flags, replay and consent.',
  },
  {
    slug: 'agents',
    file: 'agents.md',
    title: 'Agents: MCP, CLI and HTTP',
    summary: 'Every MCP tool, CLI command and API endpoint, with recipes.',
  },
  {
    slug: 'queries',
    file: 'queries.md',
    title: 'Queries',
    summary: 'Properties, filters, time ranges, every query type and SQL.',
  },
  {
    slug: 'experiments',
    file: 'experiments.md',
    title: 'Flags and experiments',
    summary: 'Flags, assignment, and how results are computed.',
  },
  {
    slug: 'privacy',
    file: 'privacy.md',
    title: 'Privacy',
    summary: "What's stored, cookieless mode, deletion, EU data.",
  },
  {
    slug: 'architecture',
    file: 'architecture.md',
    title: 'Architecture',
    summary: 'Request paths, identity, portable SQL, packages.',
  },
  {
    slug: 'lake',
    file: 'lake.md',
    title: 'The lake store',
    summary: 'Iceberg tables on R2 for high volume.',
  },
  {
    slug: 'extending',
    file: 'extending.md',
    title: 'Extending Anately',
    summary: 'Add a query type, MCP tool, storage engine or framework.',
  },
];

const DOC_LINKS = new Map(DOCS.map((d) => [d.file, `/docs/${d.slug}/`]));

const esc = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export interface Heading {
  id: string;
  text: string;
}

/** Markdown → HTML with heading anchors, links between docs, and repo links for files outside docs/. */
export function markdown(md: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = [];
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading(
        this: { parser: { parseInline(t: Tokens.Generic[]): string } },
        token: Tokens.Heading,
      ) {
        const text = this.parser.parseInline(token.tokens);
        const id = slugify(token.text);
        if (token.depth === 2) headings.push({ id, text: text.replace(/<[^>]+>/g, '') });
        if (token.depth === 1) return '';
        return `<h${token.depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${text}</h${token.depth}>\n`;
      },
      link(this: { parser: { parseInline(t: Tokens.Generic[]): string } }, token: Tokens.Link) {
        let href = token.href;
        const [file, hash] = href.split('#');
        if (file && DOC_LINKS.has(file)) href = `${DOC_LINKS.get(file)}${hash ? `#${hash}` : ''}`;
        else if (file?.startsWith('../'))
          href = `${BLOB}/${file.slice(3)}${hash ? `#${hash}` : ''}`;
        const external = /^https?:/.test(href);
        return `<a href="${esc(href)}"${external ? ' rel="noopener"' : ''}>${this.parser.parseInline(token.tokens)}</a>`;
      },
      table(this: unknown, token: Tokens.Table) {
        const cell = (c: Tokens.TableCell) => new Marked().parseInline(c.text) as string;
        return `<div class="table-wrap"><table><thead><tr>${token.header.map((h) => `<th>${cell(h)}</th>`).join('')}</tr></thead><tbody>${token.rows.map((r) => `<tr>${r.map((c) => `<td>${cell(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      },
    },
  });
  return { html: marked.parse(md) as string, headings };
}

/** The first prose line of a markdown file, for meta descriptions. */
export function lead(md: string, fallback: string): string {
  return (
    md
      .split('\n')
      .find((l) => l.trim() && !l.startsWith('#'))
      ?.replace(/[`*_[\]]|\(.*?\)/g, '')
      .slice(0, 155) ?? fallback
  );
}
