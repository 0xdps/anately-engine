import type { APIRoute } from 'astro';
import { DOCS } from '@/lib/docs';
import { read } from '@/lib/facts';

/** The markdown source of each doc, for agents. */
export function getStaticPaths() {
  return DOCS.map((doc) => ({ params: { slug: doc.slug }, props: { file: doc.file } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(read('apps', 'landing', 'docs', (props as { file: string }).file), {
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  });
