# Dataflare `just` Recipes Guide

Quick reference for managing your central Dataflare Worker and multiple projects/sites from `/Users/mac/repositories/github/0xdps/dataflare`.

- **Worker / Ingest Host:** `https://analytics.0xlabs.space`
- **Dashboard:** `https://analytics.0xlabs.space/app`

---

## Status & Dashboard

```sh
just            # List all available recipes
just status     # Check Worker health, recent events, and replay status
just open       # Open the Dataflare dashboard in your browser
just key        # Print the admin key (for dashboard login & API)
just key-read   # Print the read-only key (for sharing dashboard access)
```

---

## Managing Projects / Sites

```sh
just projects                             # List all registered projects
just add-project my-app                   # Add a project (id: lowercase a-z, 0-9, -, _)
just add-project my-app "My App"          # Add a project with a display name
just update-project my-app "New Name"     # Update an existing project's display name
just rename-project my-app "New Name"     # Alias for update-project
```

---

## Integrating a Registered Project

### Script Tag (HTML / Next.js / Astro / Static)

```html
<script defer src="https://analytics.0xlabs.space/s.js" data-project="my-app"></script>
```

### npm (`dataflare-web` for React / Vite / SPAs)

```ts
import { glass } from 'dataflare-web';

glass.init({
  host: 'https://analytics.0xlabs.space',
  project: 'my-app',
});
```

---

## Querying & Logs

```sh
just query                      # Web summary for "default" over last 7 days
just query my-app -30d          # Web summary for "my-app" over last 30 days
just events my-app              # List tracked events for "my-app"
just tail                       # Stream live Worker logs (wrangler tail)
```

---

## Build & Deploy

```sh
just build      # Build all packages in the monorepo
just migrate    # Apply pending D1 migrations remotely
just deploy     # Build, sync .glass/ artifacts, migrate D1, and deploy Worker
```
