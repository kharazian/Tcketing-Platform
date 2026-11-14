# Deployment Kit

This directory is a reusable deployment blueprint for projects that use Open Business Platform as their core. It is intentionally split from the root `docker-compose.yml`, which remains focused on local development.

## What Lives Here

- `compose.yml`: generic server runtime with `web`, `api`, `migrator`, `postgres`, and `redis`.
- `compose.proxy.yml`: optional Caddy edge proxy for HTTP/HTTPS traffic.
- `compose.stage.example.yml` and `compose.prod.example.yml`: private-project override templates.
- `env/*.env.example`: environment templates with placeholder values only.
- `proxy/Caddyfile.example`: same-origin routing for `/api`, `/health*`, `/metrics`, and the React app.
- `github-actions/*.example`: inactive deploy workflow examples for private projects.
- `scripts/deploy.example.sh`: source-build deployment example for a server with Docker.

## Core Repo Versus Private Project

Keep generic configuration here. Put real deployment values in the private project or directly on the server.

Core repo:

```txt
deploy/compose.yml
deploy/compose.proxy.yml
deploy/env/*.env.example
deploy/proxy/Caddyfile.example
deploy/github-actions/*.example
```

Private or server-only values:

```txt
deploy/compose.stage.yml
deploy/compose.prod.yml
deploy/env/stage.env
deploy/env/prod.env
deploy/proxy/Caddyfile
```

Do not commit real `stage.env`, `prod.env`, private SSH keys, production bootstrap passwords, or database passwords.

## First Server Shape

For a single Docker host such as `10.10.50.60`, run staging and production as separate Compose projects:

```txt
obp-stage
  proxy, web, api, postgres, redis

obp-prod
  proxy, web, api, postgres, redis
```

Use real domains when possible:

Workspace custom domains registered in the application still require the edge proxy to accept the hostname and provision a valid TLS certificate. Application DNS verification proves workspace ownership but does not modify Caddy/Nginx, DNS, or certificate state.

```txt
stage.example.com -> 10.10.50.60
app.example.com   -> 10.10.50.60
```

For temporary IP-based testing, use different ports in the env files, such as `8080` for staging and `80` for production.

## Source-Build Deployment

This kit does not require publishing Docker images yet. The server can build from source:

```bash
cp deploy/env/stage.env.example deploy/env/stage.env
cp deploy/compose.stage.example.yml deploy/compose.stage.yml

docker compose \
  --profile migrate \
  --env-file deploy/env/stage.env \
  -f deploy/compose.yml \
  -f deploy/compose.stage.yml \
  -f deploy/compose.proxy.yml \
  build

docker compose \
  --env-file deploy/env/stage.env \
  -f deploy/compose.yml \
  -f deploy/compose.stage.yml \
  -f deploy/compose.proxy.yml \
  up -d postgres redis

docker compose \
  --env-file deploy/env/stage.env \
  -f deploy/compose.yml \
  -f deploy/compose.stage.yml \
  -f deploy/compose.proxy.yml \
  stop api web

docker compose \
  --profile migrate \
  --env-file deploy/env/stage.env \
  -f deploy/compose.yml \
  -f deploy/compose.stage.yml \
  -f deploy/compose.proxy.yml \
  run --rm migrator

docker compose \
  --env-file deploy/env/stage.env \
  -f deploy/compose.yml \
  -f deploy/compose.stage.yml \
  -f deploy/compose.proxy.yml \
  up -d --remove-orphans
```

The example script wraps those commands:

```bash
sh deploy/scripts/deploy.example.sh stage
```

The `migrator` service is a one-shot EF Core migration runner. It uses the same database environment as the API, waits for PostgreSQL to be healthy, applies migrations, and exits. The deploy sequence keeps PostgreSQL and Redis running, stops the app containers before applying migrations, then starts the app on the new images. Keep the migrator behind the `migrate` Compose profile so normal `up` commands do not leave it running.

## GitHub Actions

Only `.github/workflows/ci.yml` is active in this core repo. Stage and production deploy workflows are intentionally stored as inactive examples so this repo does not require a self-hosted runner.

Private projects can copy:

```txt
deploy/github-actions/deploy-stage.yml.example
deploy/github-actions/deploy-prod.yml.example
```

to:

```txt
.github/workflows/deploy-stage.yml
.github/workflows/deploy-prod.yml
```

In the private project, `deploy-stage.yml` runs on pushes to `dev` and can also be started manually. `deploy-prod.yml` is manual-only.

Deploy workflows do not use SSH. When enabled in a private project, they require a self-hosted GitHub Actions runner installed on the Docker server with labels matching:

```txt
self-hosted
linux
obp-deploy
```

The runner connects outbound to GitHub, receives the job, and runs Docker commands locally on the server. This keeps deployment close to the CI style while avoiding inbound SSH access from GitHub.

The deploy workflows use `actions/checkout` on the self-hosted runner, so the source is deployed from the GitHub Actions runner workspace instead of a pre-created server checkout.

Stage checks out `dev`; prod checks out `main`.

The self-hosted runner user must be able to:

- read and write the runner workspace
- run `docker compose`

Use GitHub environments named `stage` and `prod`. Store the full env file contents in GitHub environment secrets named `STAGE_ENV_FILE` and `PROD_ENV_FILE`. The workflow writes those secrets with `umask 077` to temporary files under the runner temp directory:

```txt
$RUNNER_TEMP/obp-stage.env
$RUNNER_TEMP/obp-prod.env
```

Compose runs with explicit project names, `obp-stage` and `obp-prod`, so stage and prod do not collide when both deploy from the runner workspace. Keep long-running bind-mounted config, such as proxy config, in the checked-out `deploy/` tree or a host-owned path such as `/etc/open-business-platform/stage`.

## Later Registry Flow

When the private/core boundary is cleaner, switch deployment from source builds to registry pulls:

```txt
GitHub Actions builds images
GitHub Actions pushes to GHCR
Server pulls exact version tags
Compose restarts services
```

Until then, this kit keeps the deployment configuration reusable while avoiding premature image publishing.

## Local Docker And Shell Swaps

Use the local deployment env when you want to test the production-like Docker stack on your machine:

```bash
docker compose \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  up -d --build
```

That starts:

```txt
proxy   http://localhost:8080
web     Docker Nginx frontend
api     Docker ASP.NET API
postgres exposed on localhost:55440
redis    exposed on localhost:6385
```

The API uses a named `api-data-protection` volume so cookie encryption keys survive container recreation.

Smoke test the Docker services:

```bash
curl http://localhost:8080/health
curl http://localhost:8080/health/automation
curl -H "Authorization: Bearer $AUTOMATION_METRICS_TOKEN" http://localhost:8080/metrics
curl -I http://localhost:8080/
```

Apply migrations to the local deployment database before signing in:

```bash
docker compose \
  --profile migrate \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  run --rm --build migrator
```

If your agent sandbox cannot reach Docker-published host ports, test from inside the proxy container:

```bash
docker compose \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  exec -T proxy wget -S -O - --header 'Host: localhost' http://127.0.0.1/health
```

### Stop Docker Frontend, Run Frontend From Shell

Keep Docker API/PostgreSQL/Redis running, then stop only the web container:

```bash
docker compose \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  stop web
```

Run the frontend from the shell:

```bash
cd src/app
VITE_API_BASE_URL=http://localhost:8080 npm run dev
```

Use the Vite URL:

```txt
http://127.0.0.1:5174
```

If you want the Docker proxy to route the app root to the shell frontend, recreate only the proxy with a shell upstream:

```bash
WEB_UPSTREAM=host.docker.internal:5174 \
docker compose \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  up -d --no-deps --force-recreate proxy
```

### Stop Docker API, Run API From Shell

Keep Docker PostgreSQL/Redis running, then stop only the API container:

```bash
docker compose \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  stop api
```

Run the API from the shell against the Docker PostgreSQL/Redis ports:

```bash
APP_ENV=Staging \
ASPNETCORE_ENVIRONMENT=Staging \
ASPNETCORE_URLS=http://127.0.0.1:5080 \
AUTH_COOKIE_NAME=obp.local.shell.auth \
AUTH_COOKIE_REQUIRE_SECURE=false \
BOOTSTRAP_ADMIN_EMAIL=admin.local@example.com \
BOOTSTRAP_ADMIN_PASSWORD=local-deploy-bootstrap-password \
POSTGRES_HOST=127.0.0.1 \
POSTGRES_PORT=55440 \
POSTGRES_DB=open_business_platform_local_deploy \
POSTGRES_USER=obp_local_deploy \
POSTGRES_PASSWORD=local-deploy-postgres-password \
REDIS_HOST=127.0.0.1 \
REDIS_PORT=6385 \
dotnet run --no-launch-profile --project src/api/TicketingPlatform.Api.csproj
```

If the Docker proxy should route `/api`, `/health*`, and `/metrics` to the shell API, recreate only the proxy with a shell upstream:

```bash
API_UPSTREAM=host.docker.internal:5080 \
WEB_UPSTREAM=host.docker.internal:5174 \
docker compose \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  up -d --no-deps --force-recreate proxy
```

### Return To Full Docker

Stop the shell-run frontend/API processes, then restore the Docker services and proxy upstreams:

```bash
docker compose \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  up -d --build api web

API_UPSTREAM=api:5080 \
WEB_UPSTREAM=web:80 \
docker compose \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  up -d --no-deps --force-recreate proxy
```

Stop the local deployment stack when you are done:

```bash
docker compose \
  --env-file deploy/env/local.env.example \
  -f deploy/compose.yml \
  -f deploy/compose.stage.example.yml \
  -f deploy/compose.local.example.yml \
  -f deploy/compose.proxy.yml \
  down
```

The `down` command keeps named volumes by default. Add `-v` only when you intentionally want to delete the local deployment database and Redis data.
