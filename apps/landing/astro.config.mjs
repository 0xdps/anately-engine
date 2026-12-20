import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// The public address comes from the build environment (SITE_URL, a repository variable in CI), so no domain lives in the code.
const site = (process.env.SITE_URL || "http://localhost:4321").replace(/\/$/, "");

// Static output, served by apps/landing/wrangler.jsonc as Workers static assets.
export default defineConfig({
	site,
	output: "static",
	trailingSlash: "always",
	build: { format: "directory" },
	prefetch: { prefetchAll: false, defaultStrategy: "hover" },
	integrations: [
		react(),
		// The demo lives in public/demo (built by scripts/site-assets.ts), so list it by hand.
		sitemap({
			customPages: [`${site}/demo/`],
			filter: (page) => !page.endsWith("/404/"),
		}),
	],
	vite: { plugins: [tailwindcss()] },
});
