# E2E tests

Playwright browser tests for the blog frontend.

## Setup

Install the browser once per machine:

```sh
npx playwright install chromium
```

## Run

From the repository root:

```sh
# Build the frontend and test it locally
npm run test:e2e

# Test the deployed site instead
npm run test:e2e:live
```

The local run builds the frontend and serves it on `http://localhost:4173`. The tests talk to the production API, since the frontend's API URL is hardcoded.

Useful overrides:

- `E2E_BASE_URL` — test an already-running frontend, e.g. `E2E_BASE_URL=http://localhost:5173 npm run test:e2e`

## Agent table tests

`tests/tables.spec.ts` covers the key gate, tokenised links, expired/not-found
states and the mobile card layout. The UI tests mock the table API, so they need
no credentials and run as part of the normal suite.

To also exercise the real API end to end, set `E2E_HERMES_KEY`. That test
creates a real table (which expires after 7 days) and opens its tokenised link:

```sh
# Against production
E2E_HERMES_KEY=... E2E_BASE_URL=https://www.joshliamnice.co.uk npx playwright test tests/tables.spec.ts

# Against a local API (start it separately with `npm run dev -w @joshnice/blog-api -- --port 8787`)
VITE_API_URL=http://127.0.0.1:8787 E2E_HERMES_KEY=... npx playwright test tests/tables.spec.ts
```

The key is only read from the environment and is never written to disk.

## CI

The `E2E` workflow runs automatically after a successful `Front-end` or `API` deploy on `main`, and against the live site.

It can also be run manually from **Actions → E2E → Run workflow**, with an optional base URL override.

The front-end deploy invalidates the CloudFront cache after uploading the new build, so this runs against the new release.
