<p align="center"><img src="images/logo.webp" alt="Anately" width="96"></p>

# Anately

Open-source product analytics that lives in your Cloudflare account: web analytics, funnels and retention, session replay, feature flags and A/B tests. Deployed with one command, queried by your coding agent. Your data never leaves your account.

```sh
npx anately-cli init
```

Or paste this into your coding agent:

> Add Anately analytics to this project: run `npx anately-cli init`, track signups and purchases, then show me today's visitors.

No terminal? [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/0xdps/anately-engine) creates the same Worker, database and bucket in your account from the browser. See [Deploy from the browser](apps/landing/docs/getting-started.md#deploy-from-the-browser).

## Why Anately

- **No vendor.** Anately is a Worker, a D1 database and an R2 bucket in _your_ Cloudflare account. You pay Cloudflare's list prices: $0 on Workers Free for small sites, the $5/month Workers Paid plan for most others.
- **Built for agents.** `anately init` writes instructions, a skill and an MCP server config for your agent. Every query result carries its SQL and a dashboard link, and session replays come with a text transcript an agent can read.
- **One event stream.** Web stats, funnels, retention and trends on any property, session replay, and flags with Bayesian A/B testing.
- **Small and readable.** The browser SDK is about 4 KB gzipped. The Worker has one runtime dependency (zod).

## Quick start

1. **Create a Cloudflare API token** at [dash.cloudflare.com/profile/api-tokens](https://dash.cloudflare.com/profile/api-tokens) with _Workers Scripts: Edit_, _D1: Edit_, _Workers R2 Storage: Edit_ and _Account Settings: Read_.
2. **Deploy** from your project directory. This creates the database, the replay bucket and the Worker, then prints the snippet for your framework.

    ```sh
    CLOUDFLARE_API_TOKEN=… npx anately-cli init
    ```

3. **Add the snippet** to every page:

    ```html
    <script defer src="https://anately.<you>.workers.dev/s.js" data-project="my-app"></script>
    ```

4. **Track what matters:**

    ```js
    anately.capture('signup_completed', { plan: 'pro' });
    anately.identify(user.id, { plan: user.plan }); // after login
    ```

5. **Ask.** Open `https://anately.<you>.workers.dev/app` (sign in with `npx anately-cli key`), or ask your agent: _"Which traffic source converts best to signup?"_

Run `npx anately-cli status` to check everything end to end. See [apps/landing/docs/getting-started.md](apps/landing/docs/getting-started.md) for frameworks, custom domains and EU data residency.

## How it works

```
browser ──/s.js, /e, /r, /f──▶  Anately Worker  ──▶  D1 (events, people, flags, experiments, replay index)
agents  ──/mcp, /api───────▶  (your account) ──▶  R2 (replay chunks)
you     ──/app─────────────▶                  ──▶  optional: Pipelines → Iceberg on R2 → Basin SQL
```

Every query compiles to SQL that runs on both D1 (SQLite) and Basin SQL, so you can start on the free plan and move high-volume event storage to the lake with `anately init --lake`. More in [apps/landing/docs/architecture.md](apps/landing/docs/architecture.md).

## Documentation

- [Getting started](apps/landing/docs/getting-started.md): install, frameworks, custom domain, EU, upgrading
- [Browser SDK](apps/landing/docs/sdk.md): `init`, `capture`, `identify`, flags, replay, consent
- [Agents](apps/landing/docs/agents.md): MCP tools, CLI, HTTP API
- [Queries](apps/landing/docs/queries.md): properties, filters, time ranges, every query type, SQL
- [Experiments](apps/landing/docs/experiments.md): flags, assignment and the statistics
- [Privacy](apps/landing/docs/privacy.md): what's stored, cookieless mode, deletion
- [Architecture](apps/landing/docs/architecture.md) and [the lake store](apps/landing/docs/lake.md)
- [Extending Anately](apps/landing/docs/extending.md): add a query type, MCP tool, storage engine or framework
- [Roadmap](ROADMAP.md)

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) explains the layout and how to run everything locally without a Cloudflare account (`pnpm dev`). Coding agents should read [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE)
