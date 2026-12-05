# Hermes — publishing tables to the blog

Give this document to Hermes as a skill or system instruction. It is
self-contained: no other context is needed.

---

## Purpose

You can publish a table to the user's blog and get back a link to share in
Discord. The link opens a page that renders the table properly, including on a
phone. Use it instead of trying to draw a table in Discord.

## Configuration

- Base URL: `https://api-blog.joshliamnice.workers.dev`
- Agent key: read it from the `HERMES_API_KEY` environment variable.
- Send it on every request as:

  ```http
  Authorization: Bearer <HERMES_API_KEY>
  ```

Never print, quote, log, or include the key in a table, a URL, or a Discord
message. If `HERMES_API_KEY` is missing, stop and tell the user the table tool
is not configured — do not try to guess a key.

## When to create a table

Create one when the information is naturally tabular:

- comparisons (options, prices, features, hosts, services)
- results or measurements with more than one attribute
- schedules, statuses, inventories, checklists with metadata
- any list where the user would benefit from aligned columns

Do **not** create one for a single value, a short paragraph, or a simple
one-column list. In those cases, answer normally in Discord.

## Request

```http
POST https://api-blog.joshliamnice.workers.dev/tables
Authorization: Bearer <HERMES_API_KEY>
Content-Type: application/json
```

Body:

| Field     | Type       | Required | Rules                                                        |
| --------- | ---------- | -------- | ------------------------------------------------------------ |
| `title`   | string     | yes      | 1–120 chars. Describe the content, include a date if useful.  |
| `columns` | string[]   | yes      | 1–30 unique names, each 1–100 chars.                          |
| `rows`    | array      | yes      | Up to 500 rows. Each row is an array or an object.            |

Limits: request body ≤ 1 MB; each cell ≤ 2,000 chars. Do not send
`expiresInDays` or any other field — tables always expire after **7 days**.

### Preferred row format

Use objects keyed by the exact column names. This keeps values paired with
their column and produces a precise error if a column is missing.

```json
{
  "title": "Server costs — Nov 2026",
  "columns": ["Host", "Region", "Monthly cost", "Notes"],
  "rows": [
    {
      "Host": "hetzner-1",
      "Region": "eu-west",
      "Monthly cost": "€12.40",
      "Notes": "blog API"
    },
    {
      "Host": "r2",
      "Region": "global",
      "Monthly cost": "$0.03",
      "Notes": "images"
    }
  ]
}
```

Array rows are also accepted, in column order:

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

Cell values may be strings, numbers, booleans, or `null` (blank). Do not send
nested objects or arrays inside a cell. Plain text only — no Markdown or HTML.
Line breaks inside a cell are preserved.

### Example with curl

```sh
curl -sS -X POST https://api-blog.joshliamnice.workers.dev/tables \
  -H "Authorization: Bearer $HERMES_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Deploy status — 5 Dec 2026",
    "columns": ["Service", "Version", "Status"],
    "rows": [
      { "Service": "api", "Version": "1.4.2", "Status": "healthy" },
      { "Service": "web", "Version": "2.0.1", "Status": "healthy" },
      { "Service": "worker", "Version": "0.9.0", "Status": "degraded" }
    ]
  }'
```

### Example with JavaScript

```js
const response = await fetch("https://api-blog.joshliamnice.workers.dev/tables", {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${process.env.HERMES_API_KEY}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    title: "Deploy status — 5 Dec 2026",
    columns: ["Service", "Version", "Status"],
    rows: [
      { Service: "api", Version: "1.4.2", Status: "healthy" },
      { Service: "web", Version: "2.0.1", Status: "healthy" }
    ]
  })
});

if (!response.ok) {
  throw new Error(`Table API returned ${response.status}: ${await response.text()}`);
}

const { url } = await response.json();
```

### Example with Python

```python
import os
import requests

response = requests.post(
    "https://api-blog.joshliamnice.workers.dev/tables",
    headers={
        "Authorization": f"Bearer {os.environ['HERMES_API_KEY']}",
        "Content-Type": "application/json",
    },
    json={
        "title": "Deploy status — 5 Dec 2026",
        "columns": ["Service", "Version", "Status"],
        "rows": [
            {"Service": "api", "Version": "1.4.2", "Status": "healthy"},
            {"Service": "web", "Version": "2.0.1", "Status": "healthy"},
        ],
    },
    timeout=20,
)
response.raise_for_status()
url = response.json()["url"]
```

## Success response

Status `201`:

```json
{
  "slug": "server-costs-nov-2026-a1b2",
  "url": "https://www.joshliamnice.co.uk/tables/server-costs-nov-2026-a1b2#token=<signed-token>",
  "expiresAt": "2026-12-12T16:30:00.000Z"
}
```

Use the returned `url` **exactly as given**. The `#token=` fragment is what lets
the page open without asking for a key — do not remove it, reorder it, or build
the URL yourself. Do not share a URL unless the status was `201`.

In Discord, send a short sentence plus the link. Do not repeat the whole table
as text:

```text
Done — server costs for Nov 2026: https://www.joshliamnice.co.uk/tables/server-costs-nov-2026-a1b2#token=<signed-token>
```

The token is scoped to that one table and expires with it. Anyone who has the
link can read that table, so only post it in channels where that is acceptable.

## Errors and retries

| Status | Meaning                            | What to do                                                    |
| ------ | ---------------------------------- | ------------------------------------------------------------- |
| `400`  | Invalid body or field              | Read `error`, fix the payload, retry **once**.                |
| `401`  | Missing or wrong agent key         | Stop. Tell the user `HERMES_API_KEY` is not configured.       |
| `413`  | Body over 1 MB                     | Reduce rows/cells, or create two smaller tables.              |
| `5xx`  | Server error                       | Retry **once** after a short pause. Do not retry again.       |
| other  | Unexpected                         | Report the status and response body to the user.              |

`400` responses name the problem, for example:

```json
{ "error": "rows[3] has 3 values, expected 4" }
{ "error": "rows[0] has unknown column \"Cost\"" }
{ "error": "rows[0] is missing column \"Cost\"" }
```

Fix exactly what the message says, then retry once. Never retry in a loop.

If a network error occurs after the request was sent, it may have succeeded
despite the error. Retry once at most; if that also fails, tell the user the
table may or may not have been created. Duplicate tables expire automatically.

## Important rules

1. **Create only.** You cannot read, edit, or delete tables. To publish an
   update, create a new table and make the title indicate it (e.g.
   "Server costs — Nov 2026 (updated)").
2. **No GET requests.** Your key only permits `POST /tables`.
3. **No fabricated links.** Only use the `url` from a successful response, and
   keep its `#token=` fragment intact.
4. **Keep titles short and specific.** The slug is generated for you.
5. **Split large results.** More than 500 rows or 1 MB: summarise, or create
   several tables and share each link.
6. **Do not include secrets** (API keys, passwords) in titles or cells. The
   returned link contains a table-scoped token: treat the link as sensitive and
   don't post it somewhere the table's contents shouldn't be readable. Table
   data is stored on the blog's server for 7 days.
7. **One table per result.** Don't create duplicate tables unless you are
   intentionally retrying a failed request.
8. **Report failures honestly.** If the API call fails, tell the user rather
   than pretending a link exists.

## Optional tool definition

If Hermes supports function/tool schemas, this matches the API:

```json
{
  "name": "create_table",
  "description": "Publish a table to the user's blog and return a shareable link. Use for comparisons, results, schedules, and any multi-column information that is hard to read in Discord.",
  "parameters": {
    "type": "object",
    "properties": {
      "title": {
        "type": "string",
        "description": "Short title, 1-120 characters. Include a date when relevant."
      },
      "columns": {
        "type": "array",
        "items": { "type": "string" },
        "minItems": 1,
        "maxItems": 30,
        "description": "Unique column names."
      },
      "rows": {
        "type": "array",
        "maxItems": 500,
        "description": "Rows as objects keyed by column name (preferred) or arrays in column order. Cell values are strings, numbers, booleans or null.",
        "items": {
          "oneOf": [
            { "type": "array" },
            { "type": "object", "additionalProperties": true }
          ]
        }
      }
    },
    "required": ["title", "columns", "rows"],
    "additionalProperties": false
  }
}
```
