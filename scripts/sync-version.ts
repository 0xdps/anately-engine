/**
 * Copy the CLI's version into `ANATELY_VERSION` (packages/core/src/version.ts).
 *
 * `changeset version` bumps package.json files only; the Worker reports
 * `ANATELY_VERSION` and `pnpm build` refuses to build when the two differ. The
 * release workflow runs this right after `changeset version`
 * (`pnpm version-packages`), so the "Version packages" PR carries both.
 */

import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const cli = JSON.parse(readFileSync(new URL('packages/cli/package.json', root), 'utf8')) as {
  version: string;
};
const file = new URL('packages/core/src/version.ts', root);
const source = readFileSync(file, 'utf8');
const next = source.replace(
  /export const ANATELY_VERSION = '[^']+';/,
  `export const ANATELY_VERSION = '${cli.version}';`,
);
if (next === source && !source.includes(`ANATELY_VERSION = '${cli.version}'`)) {
  throw new Error('Could not find ANATELY_VERSION in packages/core/src/version.ts');
}
writeFileSync(file, next);
console.log(`ANATELY_VERSION = ${cli.version}`);
