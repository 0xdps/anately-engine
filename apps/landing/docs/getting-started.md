# Getting started

Anately deploys into your Cloudflare account with one command. You need a Cloudflare account and Node 20+. No terminal? Use the [Deploy to Cloudflare button](#deploy-from-the-browser) instead.

## 1. Create an API token

At [dash.cloudflare.com/profile/api-tokens](https://dash.cloudflare.com/profile/api-tokens), create a custom token with:

| Permission                                                                        | Why                             |
| --------------------------------------------------------------------------------- | ------------------------------- |
| Account › Workers Scripts › Edit                                                  | Deploy the Anately Worker       |
| Account › D1 › Edit                                                               | Create and migrate the database |
| Account › Workers R2 Storage › Edit                                               | Store session replays           |
| Account › Account Settings › Read                                                 | Find your account               |
| Zone › Workers Routes › Edit                                                      | Only with `--route`             |
| Account › Pipelines › Edit, Workers R2 Data Catalog › Edit, Workers R2 SQL › Read | Only with `--lake`              |

The token is used by the CLI on your machine. It is not stored by Anately, except in lake mode, where it becomes a Worker secret so the Worker can query Basin SQL. (Use a separate read-only token there if you prefer; see [lake.md](lake.md).)

## 2. Run `anately init`

From your project's root:

```sh
CLOUDFLARE_API_TOKEN=… npx anately-cli init
```

It will:

1. Create a D1 database (`anately`) and an R2 bucket for replays (`anately-replays`). If R2 isn't enabled on your account yet, replay is skipped; enable R2 in the dashboard and run `anately upgrade` later.
2. Deploy the Anately Worker to `https://anately.<your-subdomain>.workers.dev`, apply migrations, and set its secrets (two API keys and a salt).
3. Create a project named after your `package.json` (override with `--project`).
4. Send a test event and check it arrived.
5. Print the install snippet for your framework, and write files for your coding agent: `AGENTS.md` (and `CLAUDE.md` if you have one), `.claude/skills/anately/SKILL.md` and `.mcp.json`.
6. Write `.github/workflows/anately.yml`, so later upgrades deploy from CI rather than from your machine (see [Upgrading](#upgrading)).

It also creates `.anately/` in your project. Commit it (`config.json`, `wrangler.jsonc`, `worker.js`, `migrations/`); `credentials.json` holds your keys and is git-ignored automatically.

Useful flags:

| Flag                   |                                                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `--dry-run`            | Show what would be created, change nothing                                                                                                   |
| `--account <id>`       | Choose the account non-interactively                                                                                                         |
| `--project <id>`       | Project id (lowercase letters, digits, `-`, `_`)                                                                                             |
| `--eu`                 | Create the database and buckets in the EU jurisdiction                                                                                       |
| `--route acme.com`     | Also serve Anately from your own domain at `/_anately` (first-party, so ad blockers don't block it). Needs the domain on Cloudflare, proxied |
| `--no-route`           | Remove a route set by an earlier init                                                                                                        |
| `--retention-days <n>` | Delete events older than n days (also on `anately upgrade`)                                                                                  |
| `--lake`               | Store events in Iceberg on R2 instead of D1 (for high volume; not with --eu)                                                                 |
| `--no-replay`          | Skip replay storage                                                                                                                          |
| `--no-agent-files`     | Don't write AGENTS.md, SKILL.md or .mcp.json                                                                                                 |
| `--no-ci`              | Don't write `.github/workflows/anately.yml`                                                                                                  |
| `--json`               | Machine-readable output                                                                                                                      |

`anately init` is safe to re-run: it finds existing resources and keeps your keys.

Each deployment is named after its project (`anately-<project>`: Worker, D1 database, replay bucket), so several sites can each have their own Anately in one Cloudflare account. Pass `--name` to choose another.

**Sites not on Cloudflare** (Vercel, Netlify): load the snippet straight from the Worker's URL. A rewrite or proxy from your own domain makes every visitor look like the proxy's server, which breaks countries and cookieless visitor counts.

**Cookie banners:** load Anately with `data-persistence="cookieless"` (it stores nothing on the device, so it can run before consent) and call `anately.consent(true)` when the visitor accepts, `anately.consent(false)` when they reject. Cross-day visitor ids and session replay start after consent; add `data-replay-cookieless="true"` to record visitors who haven't chosen yet, still storing nothing on the device. Add Anately to your privacy page.

## 3. Add the snippet

The script tag works everywhere and needs no build step ([plain HTML guide](https://www.anately.app/guides/html/)):

```html
<script defer src="https://anately.<you>.workers.dev/s.js" data-project="my-app"></script>
```

| Framework                                                     | Where                                                                                                                                           |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| [Next.js](https://www.anately.app/guides/nextjs/)             | `app/layout.tsx`: `<Script src="…/s.js" data-project="my-app" strategy="afterInteractive" />` from `next/script`                                |
| [Astro](https://www.anately.app/guides/astro/)                | `src/layouts/Layout.astro`, with `is:inline` on the script tag                                                                                  |
| [SvelteKit](https://www.anately.app/guides/sveltekit/)        | `src/app.html`                                                                                                                                  |
| [Nuxt](https://www.anately.app/guides/nuxt/)                  | `app.head.script` in `nuxt.config.ts`                                                                                                           |
| [Remix / React Router](https://www.anately.app/guides/remix/) | `app/root.tsx`                                                                                                                                  |
| [Vite apps](https://www.anately.app/guides/vite/)             | `npm i anately-web`, then `anately.init({ host, project })` in `main.ts`                                                                        |
| Server-side                                                   | `POST <host>/e`; see [sdk.md](sdk.md#server-side-events) and the [Cloudflare Workers guide](https://www.anately.app/guides/cloudflare-workers/) |

## 4. Track what matters

Pageviews, clicks on links and buttons, JavaScript errors and web vitals are captured automatically. Add the events that describe your product:

```js
anately.capture("signup_completed", { plan: "pro" });
anately.identify(user.id, { plan: user.plan, company_size: 12 }); // after login or signup
```

Without JavaScript:

```html
<button data-anately-event="pricing_cta_clicked" data-anately-prop-plan="pro">Start trial</button>
```

Name events `object_action` in snake_case and past tense. Put details in properties, and never send emails, names or other personal data.

Document every custom event once it is shipping. Agents and teammates need to know **how and when** it fires, and **what each property means**:

```sh
npx anately-cli events signup_completed --describe "Fired when the user finishes signup after email verification."
```

Prefer the MCP `define_event` tool so you can set property meanings in the same call (`plan` → chosen plan id, etc.). `list_events` returns an `undocumented` list; clear it before building funnels or trends on those events.

## 5. Look at the data

- **Dashboard:** `https://anately.<you>.workers.dev/app`. Sign in with the key from `npx anately-cli key`. Share a view-only dashboard with `npx anately-cli key --read`. To sign in on a phone, open `https://anately.<you>.workers.dev/app#key=<key>` (or a QR code of it): the dashboard saves the key and removes it from the address bar. Treat that link like the key itself.
- **Your agent:** with `.mcp.json` in place, ask "what were our top traffic sources this week?". See [agents.md](agents.md).
- **Terminal:** `npx anately-cli query web --from -7d`, `npx anately-cli events`, `npx anately-cli --help`.

## Deploy from the browser

The button creates the Worker, the D1 database and the R2 bucket in your account without installing anything:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/0xdps/anately-engine)

1. Click it and sign in to Cloudflare and to GitHub (or GitLab). Cloudflare makes a copy of the repository in your account.
2. Fill in the secrets it asks for, generating each with `openssl rand -hex 32`. `ANATELY_ADMIN_KEY` signs you in to the dashboard and the API, so keep it. `ANATELY_READ_KEY` is for sharing read-only access and `ANATELY_SALT_SECRET` hardens cookieless visitor ids; the form explains both.
3. Deploy. Cloudflare builds the copy, creates the database (`anately`) and the bucket (`anately-replays`), applies the migrations and deploys.
4. Open `https://anately.<your-subdomain>.workers.dev/app`, sign in with the admin key and add your site on the Sites page. It shows the snippet for [step 3](#3-add-the-snippet).

To use the CLI or an agent against it, give them the address and the key:

```sh
ANATELY_HOST=https://anately.<your-subdomain>.workers.dev ANATELY_API_KEY=<your admin key> npx anately-cli status
```

This route doesn't do everything `anately init` does: there's no `.anately/` folder, no agent files (`AGENTS.md`, `.mcp.json`) and no CI workflow, and it can't set up `--route`, `--eu` or `--lake`. Add a custom domain in the Worker's settings in the Cloudflare dashboard.

Session replay stores recordings in R2. If R2 isn't enabled on your account, enable it in the dashboard first (Cloudflare may ask for a payment method). To run without replay, delete the `r2_buckets` entry from `wrangler.jsonc` in your copy.

**Upgrading:** Cloudflare redeploys your copy whenever it changes, applying new migrations each time. To upgrade, sync your copy with `0xdps/anately-engine` (on GitHub, _Sync fork_). The upgrade banner in the dashboard suggests `npx anately-cli upgrade`, which only applies to deployments made with `anately init`.

## Upgrading

Init is the only deploy that has to run on your machine. After that, the Anately version is pinned in `.anately/config.json` and `.github/workflows/anately.yml` deploys whatever `.anately/` holds when it changes on your default branch.

One-time setup, right after init (agents should do this as part of init):

1. Add a repository secret `CLOUDFLARE_API_TOKEN` holding a Cloudflare API token with the same scopes as init: `gh secret set CLOUDFLARE_API_TOKEN`.
2. Commit `.anately/` and `.github/workflows/anately.yml` and push. (`credentials.json` stays git-ignored; the Worker's keys were set by init and survive every deploy.)

To upgrade:

```sh
npx anately-cli@latest upgrade   # stages the new Worker, migrations and version into .anately/; deploys nothing
git add .anately && git commit -m "Upgrade Anately" && git push   # or open a PR; CI migrates and deploys
```

In CI, the workflow runs `npx anately-cli@<pinned version> upgrade --ci`, which applies migrations and redeploys without prompts or local credentials.

- No workflow yet (installed before this existed, or with `--no-ci`)? `npx anately-cli ci` writes it. Options: `--branch`, `--secret`. A workflow you have edited by hand (without the generated header) is left alone.
- No GitHub Actions? Without the workflow, `anately upgrade` deploys directly, as before. `anately upgrade --local` forces a direct deploy even when the workflow exists; use it only in emergencies, since the repo then no longer matches what is live.
- `anately upgrade` refuses to replace a newer Worker with an older one (for example a stale `npx` cache). Use `@latest`. `--allow-downgrade` overrides this.

You'll also be told when an upgrade is available: the dashboard shows a banner after login, `anately status` (and other CLI commands) print a reminder, and MCP/`overview` include `upgradeAvailable` so agents can ask you to run the command above.

## Removing Anately

Delete the Worker, the D1 database and the R2 buckets from the Cloudflare dashboard (they're all named after `--name`, `anately` by default), then delete `.anately/` and the Anately section of `AGENTS.md`.
