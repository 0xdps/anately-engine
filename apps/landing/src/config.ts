/**
 * Site-wide settings. Change SITE_URL when the site moves to its own domain:
 * canonical links, the sitemap, Open Graph tags and llms.txt all follow it.
 */

export const SITE_URL = 'https://www.anately.app';
export const REPO = 'https://github.com/0xdps/anately-engine';
export const INSTALL = 'npx anately-cli init';
export const AGENT_PROMPT =
  "Add Anately analytics to this project: run `npx anately-cli init`, track signups and purchases, then show me today's visitors.";

/**
 * Anately measuring its own site: set ANATELY_HOST to your Worker URL to turn it on.
 * Every page then loads the SDK in cookieless mode and records every visit for session
 * replay, storing nothing on the device; the copy buttons send events. Empty string removes it.
 */
export const ANATELY_HOST = '';
export const ANATELY_PROJECT = 'anately-site';

/**
 * Meta Pixel for the website's own ad measurement (page views, plus the copy
 * events in client/main.ts). It is not a secret: the id is public in every page.
 * Empty string removes it.
 */
export const META_PIXEL_ID = '';
