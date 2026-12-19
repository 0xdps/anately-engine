import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// Static output, served by apps/landing/wrangler.jsonc as Workers static assets.
export default defineConfig({
  site: 'https://www.anately.app',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  integrations: [
    react(),
    // The demo lives in public/demo (built by scripts/site-assets.ts), so list it by hand.
    sitemap({
      customPages: ['https://www.anately.app/demo/'],
      filter: (page) => !page.endsWith('/404/'),
    }),
  ],
  vite: { plugins: [tailwindcss()] },
});
