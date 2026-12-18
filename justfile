# Anately central Worker & multi-project management

cli := "node packages/cli/dist/anately.js"
wrangler := "npx wrangler"
wrangler_cfg := ".anately/wrangler.jsonc"
# Cloudflare resource names from before the rename; renaming them would mean new resources.
d1_name := "dataflare"
dashboard_url := "https://analytics.0xlabs.space/app"

# List all recipes
default:
    @just --list

# Check Worker health, recent events, and replay status
status:
    {{cli}} status

# Open the Anately dashboard in your browser
open:
    open {{dashboard_url}}

# Print the admin key (for dashboard login & API)
key:
    {{cli}} key

# Print the read-only key (for sharing dashboard access)
key-read:
    {{cli}} key --read

# List all registered projects / sites
projects:
    {{cli}} projects

# Add a new project / site (id: lowercase a-z, 0-9, -, _)
add-project id name="":
    @if [ -n "{{name}}" ]; then \
        {{cli}} projects add "{{id}}" --name "{{name}}"; \
    else \
        {{cli}} projects add "{{id}}"; \
    fi

# Update a project's display name (fixes typos; uses upsert on id)
update-project id name:
    {{cli}} projects add "{{id}}" --name "{{name}}"

# Alias for update-project
rename-project id name:
    @just update-project "{{id}}" "{{name}}"

# Show web analytics summary for a project (default: last 7 days)
query project="default" from="-7d":
    {{cli}} query web --project "{{project}}" --from "{{from}}"

# List events for a project
events project="default":
    {{cli}} events --project "{{project}}"

# Stream live Worker logs
tail:
    {{wrangler}} tail --config {{wrangler_cfg}}

# Build all packages in the monorepo
build:
    pnpm build

# Apply pending D1 migrations to the remote database
migrate:
    {{wrangler}} d1 migrations apply {{d1_name}} --remote --config {{wrangler_cfg}}

# Rebuild worker, sync .anately/ artifacts, migrate D1, and deploy
deploy: build
    cp packages/worker/dist/worker.js .anately/worker.js
    cp packages/worker/migrations/*.sql .anately/migrations/
    {{wrangler}} d1 migrations apply {{d1_name}} --remote --config {{wrangler_cfg}}
    {{wrangler}} deploy --config {{wrangler_cfg}}
