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

## CI

The `E2E` workflow runs automatically after a successful `Front-end` or `API` deploy on `main`, and against the live site.

It can also be run manually from **Actions → E2E → Run workflow**, with an optional base URL override.

The front-end deploy invalidates the CloudFront cache after uploading the new build, so this runs against the new release.
