import type { APIRoute } from 'astro';
import { GUIDES } from '@/lib/guides';

/** Each guide as markdown, for agents. */
export function getStaticPaths() {
  return GUIDES.map((g) => ({
    params: { slug: g.slug },
    props: { text: `# ${g.title}\n\n${g.body}` },
  }));
}

export const GET: APIRoute = ({ props }) =>
  new Response((props as { text: string }).text, {
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  });
