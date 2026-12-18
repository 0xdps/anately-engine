import type { APIRoute } from 'astro';
import { SITE_URL } from '@/lib/site';

// Search and AI crawlers are welcome: being found, quoted and recommended is the point.
const AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
];

export const GET: APIRoute = () =>
  new Response(
    `User-agent: *
Allow: /

# AI search and assistants: welcome. /llms.txt has a summary written for you.
${AI_BOTS.map((b) => `User-agent: ${b}\nAllow: /`).join('\n')}

Sitemap: ${SITE_URL}/sitemap-index.xml
`,
    { headers: { 'content-type': 'text/plain; charset=utf-8' } },
  );
