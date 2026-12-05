# Agent tables — wire contract

A small API that lets Hermes (or any agent) publish a table and returns a URL that
renders it on the blog. Tables are immutable and expire after **7 days**.

This document is the source of truth shared by the API, frontend and e2e suites.

## Resource

| Field       | Type                     | Notes                                              |
| ----------- | ------------------------ | -------------------------------------------------- |
| `slug`      | string                   | URL-safe, e.g. `server-costs-nov-2026-a1b2`        |
| `title`     | string                   | ≤ 120 chars                                        |
| `columns`   | string[]                 | 1–30 unique names, each ≤ 100 chars                |
| `rows`      | string[][]               | ≤ 500 rows, one value per column                   |
| `createdAt` | ISO 8601 string          |                                                    |
| `expiresAt` | ISO 8601 string          | `createdAt + 7 days`                               |

Cells are always strings on the wire. Agents may send strings, numbers, booleans
or `null`; the API normalises them (`null` → `""`).

## Authentication

Writes and reads use Bearer tokens:

| Key               | Secret name       | Allowed routes                     |
| ----------------- | ----------------- | ---------------------------------- |
| Agent key         | `HERMES_API_KEY`  | `POST /tables`                     |
| View key          | `TABLE_VIEW_KEY`  | `GET /tables/:slug` (bare links)   |
| Link token        | issued by `POST`  | `GET /tables/:slug` (one table)    |

The view key cannot create, and the agent key cannot read. Missing or wrong
credentials return `401 { "error": "Unauthorized" }`.

### Link tokens

`POST /tables` returns a URL whose fragment contains a signed token:

```
https://www.joshliamnice.co.uk/tables/server-costs-nov-2026-a1b2#token=<signed-token>
```

The frontend sends that token as the Bearer credential. It is an HMAC of the
slug and the table's expiry, signed with `TABLE_VIEW_KEY`, so:

- it only unlocks the table it was issued for;
- it stops working when the table expires;
- it can be revoked by rotating `TABLE_VIEW_KEY` (all outstanding links stop
  working);
- being in the fragment, it is never sent to CloudFront/S3 or server logs.

A bare `/tables/:slug` link still works with the view key.

Table routes are not rate limited; the keys are 256-bit random values, so
guessing is not a realistic attack. (The rest of the blog API keeps its existing
rate limits.)

## POST /tables

```http
POST /tables
Authorization: Bearer <HERMES_API_KEY>
Content-Type: application/json
```

```json
{
  "title": "Server costs — Nov 2026",
  "columns": ["Host", "Region", "Monthly cost", "Notes"],
  "rows": [
    ["hetzner-1", "eu-west", "€12.40", "blog API"],
    ["r2", "global", "$0.03", "images"]
  ]
}
```

Rows may also be objects keyed by column name. Object rows are normalised into
column order; unknown keys and missing keys are errors so agent mistakes are
caught rather than silently blanked.

```json
{
  "title": "Server costs — Nov 2026",
  "columns": ["Host", "Monthly cost"],
  "rows": [{ "Host": "hetzner-1", "Monthly cost": "€12.40" }]
}
```

**201 response**

```json
{
  "slug": "server-costs-nov-2026-a1b2",
  "url": "https://www.joshliamnice.co.uk/tables/server-costs-nov-2026-a1b2#token=<signed-token>",
  "expiresAt": "2026-12-12T16:30:00.000Z"
}
```

The `url` is what Hermes should post into Discord. The `#token=` fragment is
what makes the link open without asking for the view key.

**Errors**

| Status | Meaning                                                       |
| ------ | ------------------------------------------------------------- |
| 400    | Body is not valid JSON, or a field failed validation          |
| 401    | Missing/invalid key                                           |
| 413    | Body over 1 MB                                                |
| 500    | Unexpected server error                                       |

Validation errors name the offending field/row, e.g.
`{ "error": "rows[3] has 3 values, expected 4" }`, so an agent can correct and
retry.

## GET /tables/:slug

```http
GET /tables/server-costs-nov-2026-a1b2
Authorization: Bearer <TABLE_VIEW_KEY or link token>
```

**200 response**

```json
{
  "slug": "server-costs-nov-2026-a1b2",
  "title": "Server costs — Nov 2026",
  "columns": ["Host", "Region", "Monthly cost", "Notes"],
  "rows": [["hetzner-1", "eu-west", "€12.40", "blog API"]],
  "createdAt": "2026-12-05T16:30:00.000Z",
  "expiresAt": "2026-12-12T16:30:00.000Z"
}
```

| Status | Meaning                                    |
| ------ | ------------------------------------------ |
| 200    | Table found                                |
| 401    | Missing/invalid view key or link token     |
| 404    | Unknown slug                               |
| 410    | Table existed but has expired              |

Responses are sent with `Cache-Control: no-store` and must not be cached.

## Expiry and cleanup

- `expires_at` is set once at creation; clients cannot override the 7 days.
- Link tokens are bound to the table's slug and expiry, so they cannot outlive it.
- Reads refuse expired rows (`410`) before cleanup runs.
- A daily Worker cron (`0 4 * * *`) deletes expired rows.

## Local development

```sh
# 1. API keys for local dev (never commit .dev.vars)
cp api/.dev.vars.example api/.dev.vars

# 2. Create the local D1 table
npm run db:migrate:local -w @joshnice/blog-api

# 3. Run the API
npm run dev -w @joshnice/blog-api -- --port 8787

# 4. Create a table
curl -X POST http://localhost:8787/tables \
  -H "Authorization: Bearer local-hermes-key" \
  -H "Content-Type: application/json" \
  -d '{"title":"Local test","columns":["A","B"],"rows":[[1,2]]}'

# 5. Read it
curl http://localhost:8787/tables/<slug> \
  -H "Authorization: Bearer local-view-key"
```

Allowed local origins: `http://localhost:5173`, `http://localhost:4173`,
`http://127.0.0.1:5173`, `http://127.0.0.1:4173`.

## Frontend contract (next phase)

- Routes: `/tables/:slug` (no index page for now).
- A `#token=` link opens directly; a bare link asks for the view key.
- View key is entered once, stored in `localStorage`, sent as a Bearer token.
- API base URL comes from `VITE_API_URL`, falling back to the production Worker.
- Mobile (< `sm`): render stacked cards; desktop: a real table with sticky header.

### data-testid registry

| testid                | Element                                        |
| --------------------- | ---------------------------------------------- |
| `table-key-gate`      | Key entry container shown when no key stored   |
| `table-key-input`     | Key input                                      |
| `table-key-submit`    | Key submit button                              |
| `table-title`         | Table heading                                  |
| `table-view`          | Desktop `<table>`                              |
| `table-row`           | Each `<tr>` body row                           |
| `table-mobile-list`   | Mobile card container                          |
| `table-mobile-card`   | Each mobile row card                           |
| `table-expired`       | Expired-state message                          |
| `table-error`         | Generic error-state message                    |
| `table-copy-link`     | Copy-link button                               |
| `table-forget-key`    | Forget-key button                              |

## Deploy order

`api.yml` syncs all Worker secrets from GitHub repository secrets on every
deploy. Add these two under **Settings → Secrets and variables → Actions**
before pushing:

- `HERMES_API_KEY`
- `TABLE_VIEW_KEY`

Generate each with `openssl rand -hex 32` and store it in your password manager.

1. Apply `api/src/schema/create-report-tables.sql` to remote D1:

   ```sh
   npm run db:migrate -w @joshnice/blog-api
   ```

2. Add the two repository secrets above.
3. Push the `api/**` change (or run **Actions → API → Run workflow**).
4. Deploy the frontend.

For an urgent rotation without a code change, `wrangler secret put` from `api/`
works immediately, but also update the GitHub secret so the next deploy does
not restore the old value.

`PUBLIC_WEB_URL` is a normal Worker var (defaults to
`https://www.joshliamnice.co.uk`) used to build the returned URL.
