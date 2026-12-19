/**
 * Local configuration, kept in a `.anately/` folder at the project root:
 *
 *   .anately/config.json       deployment settings (commit this)
 *   .anately/credentials.json  API keys (git-ignored)
 *   .anately/wrangler.jsonc    generated Worker config (commit this)
 *   .anately/worker.js         the deployed Worker bundle (commit this)
 *   .anately/migrations/       D1 migrations
 *
 * Environment variables override files, for CI and agents:
 * ANATELY_HOST, ANATELY_API_KEY, ANATELY_PROJECT.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export interface AnatelyConfig {
  /** Worker name. */
  name: string;
  accountId: string;
  /** Public URL of the Worker, e.g. https://anately.acme.workers.dev */
  host: string;
  /** Default project id. */
  project: string;
  store: 'd1' | 'lake';
  d1: { name: string; id: string };
  /**
   * Session replay storage. `null`: not set up yet (for example R2 was not enabled), and
   * `anately upgrade` tries again. `false`: turned off with `--no-replay`, so it stays off.
   */
  replay:
    | {
        bucket: string;
        /** "eu" when the bucket was created in the EU jurisdiction; the Worker binding must say so. */
        jurisdiction?: 'eu';
        /**
         * A default-jurisdiction bucket an EU deployment wrote replays to before 0.8.1, bound as
         * REPLAYS_LEGACY until the hourly job has moved its objects into the EU bucket. Remove it
         * (and the bucket) once the Worker logs `legacyMoved: 0` on consecutive runs.
         */
        legacyBucket?: string;
      }
    | null
    | false;
  lake: {
    bucket: string;
    namespace: string;
    streams: { events: string; identities: string };
    /** Schema version the Worker writes (absent: 1). The streams above are this version's. */
    version?: number;
    /** Table versions that hold data, which queries read together (absent: [1]). */
    versions?: number[];
  } | null;
  /** Optional route on your own domain, e.g. "acme.com/_anately/*". */
  route: string | null;
  /** Delete events older than this many days (D1 store). Unset keeps them. */
  retentionDays?: number | null;
  eu: boolean;
  /** Anately version last deployed. */
  version: string;
}

export interface Credentials {
  adminKey: string;
  readKey: string;
  saltSecret: string;
}

export const ANATELY_DIR = '.anately';

/** The nearest directory (from cwd upwards) containing `.anately/`, else the nearest with package.json, else cwd. */
export function projectRoot(start = process.cwd()): string {
  let dir = resolve(start);
  let pkg: string | null = null;
  for (;;) {
    if (existsSync(join(dir, ANATELY_DIR, 'config.json'))) return dir;
    if (!pkg && existsSync(join(dir, 'package.json'))) pkg = dir;
    const parent = dirname(dir);
    if (parent === dir) return pkg ?? resolve(start);
    dir = parent;
  }
}

export function anatelyDir(root = projectRoot()): string {
  return join(root, ANATELY_DIR);
}

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

export function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

export function loadConfig(root = projectRoot()): AnatelyConfig | null {
  return readJson<AnatelyConfig>(join(anatelyDir(root), 'config.json'));
}

export function saveConfig(config: AnatelyConfig, root = projectRoot()): void {
  writeJson(join(anatelyDir(root), 'config.json'), config);
}

export function loadCredentials(root = projectRoot()): Credentials | null {
  return readJson<Credentials>(join(anatelyDir(root), 'credentials.json'));
}

export function saveCredentials(credentials: Credentials, root = projectRoot()): void {
  const dir = anatelyDir(root);
  writeJson(join(dir, 'credentials.json'), credentials);
  // Keep keys out of git even if the user commits .anately/.
  writeFileSync(join(dir, '.gitignore'), 'credentials.json\n');
}

/** Where to send API calls, from env vars or `.anately/`. */
export function connection(): { host: string; key: string; project: string | undefined } {
  const config = loadConfig();
  const credentials = loadCredentials();
  const host = process.env.ANATELY_HOST ?? config?.host;
  const key = process.env.ANATELY_API_KEY ?? credentials?.adminKey;
  if (!host || !key) {
    throw new UsageError(
      'No Anately deployment found here.',
      'Run `npx anately-cli init` in your project, or set ANATELY_HOST and ANATELY_API_KEY.',
    );
  }
  return {
    host: host.replace(/\/+$/, ''),
    key,
    project: process.env.ANATELY_PROJECT ?? config?.project,
  };
}

/** An error with a suggestion, printed without a stack trace. */
export class UsageError extends Error {
  readonly hint?: string;
  constructor(message: string, hint?: string) {
    super(message);
    this.name = 'UsageError';
    this.hint = hint;
  }
}
