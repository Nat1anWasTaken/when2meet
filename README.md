# when2meet.app

An app that helps you and your team find meeting times.

![thumbnail](/static/thumbnail.png)

## What is this?

> Every time I try to schedule a meeting with my team, it usually turns into several rounds of “Can you do XX o’clock?” followed by “No, I'm dating my girlfriend at that time.” and then we have to keep searching for another time. This wastes a lot of time, so I built this app to help people quickly find a time when everyone is available.

## Running locally

### Prerequisites

- Node.js 20+ (Node.js 22.12+ recommended for the deployment CLI)
- pnpm
- PostgreSQL database

### Installation

1. Clone the repository:

```bash
git clone https://github.com/Nat1anWasTaken/when2meet.git
cd when2meet
```

2. Install dependencies:

```bash
pnpm install
```

3. Set up environment variables:

```bash
cp .env.example .env
```

4. Configure your environment variables in `.env`:

```env
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:5173

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=

DATABASE_URL="postgres://user:password@host:port/db-name"

```

5. Run database migrations:

```bash
pnpm db:migrate
```

6. Start the development server:

```bash
pnpm dev
```

Visit `http://localhost:5173` to see the application running.

## Deploying to Cloudflare Pages

The app uses `@sveltejs/adapter-cloudflare` and is configured for Cloudflare Pages via `wrangler.toml`:

- Build command: `pnpm build`
- Build output directory: `.svelte-kit/cloudflare`
- Compatibility flags: `nodejs_compat`
- A `HYPERDRIVE` binding for PostgreSQL. Hosts using a private CA such as Aiven must upload their project CA certificate to Cloudflare and configure Hyperdrive with `verify-full`, because Workers cannot trust a custom CA on direct `cloudflare:sockets` connections. The Hyperdrive connection string is used at runtime when the binding is present.

Non-secret variables (`BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GITHUB_CLIENT_ID`) are defined under `[vars]` in `wrangler.toml`, with `BETTER_AUTH_URL` set to the public URL (for example `https://when2meet.app`). Set the secret variables (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET`) on the Pages project for both Production and Preview. Runtime variables are read with `$env/dynamic/private`, so secrets do not need to be present at build time. `DATABASE_URL` is also read as a fallback for local development without a Hyperdrive binding.

To test the built Worker locally with Wrangler, start a local PostgreSQL database and expose it to the local Hyperdrive binding:

```bash
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE="postgres://postgres:postgres@localhost:5432/when2meet"
pnpm build
pnpm exec wrangler pages dev .svelte-kit/cloudflare
```

Create `.dev.vars` with the remaining variables (for example `BETTER_AUTH_URL=http://localhost:8788` and local OAuth credentials). Without a Hyperdrive binding, the app falls back to `DATABASE_URL`.

The database client is created per request, so each Cloudflare Workers isolate connects to PostgreSQL on demand.

## Public MCP server

The production MCP resource is derived from `BETTER_AUTH_URL` and exposed at:

```text
https://your-domain.example/mcp
```

It supports OAuth 2.1 discovery, Client ID Metadata Documents (CIMD), rate-limited Dynamic Client Registration compatibility, refresh tokens through `offline_access`, and the MCP `2026-07-28` stateless POST protocol. The available tools can list and inspect events, rank meeting times, create or update events, and replace the authorized user's availability. Agents can also leave an event or delete an event the user organizes; both are marked destructive and require the event's exact name as confirmation. Events are readable as `when2meet://events/{event_id}` resources, and the server offers `plan_meeting`, `fill_my_availability` and `pick_meeting_time` prompts. Changes to other participants are never exposed.

Permissions are split into four OAuth scopes, and each tool is only offered when the token carries its scope. On the consent page users can uncheck any of them except `events:read`:

| Scope                    | Unlocks                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------- |
| `events:read` (required) | `list_my_events`, `get_event`, `find_best_times`, event resources, `pick_meeting_time` |
| `events:write`           | `create_event`, `update_event`, `plan_meeting`                                         |
| `events:delete`          | `delete_event`                                                                         |
| `availability:write`     | `set_my_availability`, `leave_event`, `fill_my_availability`                           |

Before deploying:

1. Set `BETTER_AUTH_URL` to the public HTTPS origin (for production, `https://when2meet.app`).
2. Apply `drizzle/0002_mcp_oauth.sql` and `drizzle/0003_mcp_events_delete_scope.sql` with `pnpm db:migrate` and verify the OAuth tables exist. `0003` lets OAuth clients registered before `events:delete` existed request it; without it they get `invalid_scope` when reconnecting.
3. Confirm these public discovery URLs respond successfully:
    - `/.well-known/oauth-protected-resource/mcp`
    - `/.well-known/oauth-authorization-server/api/auth`
    - `/api/auth/.well-known/openid-configuration`
4. Confirm an unauthenticated `POST /mcp` returns an OAuth `WWW-Authenticate` challenge.

Important migration note: `drizzle/0001_drop_all_tables.sql` is a historical destructive migration. On an existing database that still contains production `event` and `participant` data, baseline/mark `0001` as already applied before running `0002`; do not execute `0001` against live data. Migration `0002` recreates those tables when absent, but it cannot recover rows previously deleted by `0001`.

### Connect from ChatGPT

Open [chatgpt.com/plugins](https://chatgpt.com/plugins), choose **Add custom MCP server**, enter `https://when2meet.app/mcp`, choose OAuth and complete the When2Meet sign-in/consent flow. Custom MCP servers are currently limited to ChatGPT Business and Enterprise/Edu workspaces on the web. See [Developer mode and MCP apps in ChatGPT](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt).

### Connect from Claude

In Claude, open **Settings → Connectors → Add custom connector** and enter `https://when2meet.app/mcp`. No client ID or secret is needed: Claude registers itself through CIMD or Dynamic Client Registration. See [Add a connector that isn't in the directory](https://claude.com/docs/connectors/custom/remote-mcp).

### Connect from Gemini

Gemini's custom MCP connectors require a pre-registered confidential client. Register one once:

```bash
curl -X POST https://when2meet.app/api/auth/oauth2/register \
  -H 'content-type: application/json' \
  -d '{"client_name":"Gemini","redirect_uris":["https://vertexaisearch.cloud.google.com/oauth-redirect"],"token_endpoint_auth_method":"client_secret_basic","grant_types":["authorization_code","refresh_token"],"response_types":["code"]}'
```

Then add the MCP server with:

- MCP server URL: `https://when2meet.app/mcp`
- Authorization URL: `https://when2meet.app/api/auth/oauth2/authorize`
- Token URL: `https://when2meet.app/api/auth/oauth2/token`
- Client ID / secret: from the response above
- Scopes: `events:read events:write events:delete availability:write offline_access` (`events:read` and `offline_access` are required, because Gemini's **Verify** needs a refresh token; drop any of the others you don't want Gemini to have)
- **Enable PKCE**: on (required, because `offline_access` needs PKCE)
- **Use HTTP Basic Authentication**: on (matches `client_secret_basic`)

See [Set up a custom MCP server connection](https://docs.cloud.google.com/gemini-enterprise/client/team/admin/custom-mcp-server).

### Compatibility notes

The endpoint serves both the 2026-07-28 stateless protocol and 2025-era clients (`initialize` handshake, protocol versions 2025-03-26 through 2025-11-25). Authorization requests without an RFC 8707 `resource` parameter default to the `/mcp` resource, so tokens are always audience-bound to it.

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Make your changes and ensure tests pass
4. Run linting: `pnpm lint`
5. Submit a pull request

# Credit

This project is heavily inspired by [when2meet.com](https://when2meet.com). So if

## License

This project is licensed under the GNU Affero General Public License v3.0 - see the [LICENSE](LICENSE) file for details.

---

Built with ❤️.
