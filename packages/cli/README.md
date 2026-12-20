<img src="../../apps/landing/public/logo.webp" alt="Anately" width="64">

# anately

The CLI for [Anately](https://github.com/0xdps/anately-engine): open-source, agent-first analytics (web, product, session replay, A/B tests) that runs in your own Cloudflare account.

```sh
CLOUDFLARE_API_TOKEN=… npx anately-cli init
```

`anately init` creates a D1 database, an R2 bucket and a Worker in your account, then prints the snippet for your framework and writes `AGENTS.md`, a Claude Code skill and `.mcp.json` so your coding agent can use Anately straight away.

```sh
npx anately-cli status                       # check the deployment end to end
npx anately-cli query web --from -7d         # ask questions from the terminal
npx anately-cli query funnel --steps '$pageview,signup_completed'
npx anately-cli sql "SELECT event, COUNT(*) AS n FROM events GROUP BY event"
npx anately-cli flags set new-checkout --variants control:50,test:50
npx anately-cli mcp                          # MCP server over stdio (what .mcp.json runs)
npx anately-cli@latest upgrade               # stage a new version into .anately/ (CI deploys it)
npx anately-cli ci                           # write the GitHub Actions workflow that deploys .anately/
npx anately-cli --help
```

Every command takes `--json`. Docs: [getting started](https://github.com/0xdps/anately-engine/blob/trunk/apps/landing/docs/getting-started.md), [agents](https://github.com/0xdps/anately-engine/blob/trunk/apps/landing/docs/agents.md). License: MIT.
