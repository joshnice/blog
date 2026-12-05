import { expect, Page, test } from "@playwright/test";

const API_ORIGIN = new URL(
    process.env.VITE_API_URL ?? "https://api-blog.joshliamnice.workers.dev"
).origin;

const VIEW_KEY = "test-view-key";
const LINK_TOKEN = "test-link-token";

const TABLE = {
    slug: "test-table",
    title: "Deployment status",
    columns: ["Service", "Cost", "Link", "Notes"],
    rows: [
        ["api", "12.40", "https://example.com/api", ""],
        ["web", "3", "https://example.com/web", "line one\nline two"],
        ["worker", "0.5", "", "degrades <b>safely</b>"],
    ],
    createdAt: "2026-12-05T12:00:00.000Z",
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
};

type MockOptions = {
    status?: number;
    body?: unknown;
};

async function mockTablesApi(page: Page, options: MockOptions = {}) {
    await page.route(
        url => url.origin === API_ORIGIN && url.pathname.startsWith("/tables/"),
        async route => {
            const headers = {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "Authorization, Content-Type",
                "Access-Control-Allow-Methods": "GET, OPTIONS",
                "Content-Type": "application/json",
            };

            if (route.request().method() === "OPTIONS") {
                await route.fulfill({ status: 204, headers });
                return;
            }

            const status = options.status ?? 200;

            if (status === 200) {
                const authorization = route.request().headers()["authorization"];

                if (authorization !== `Bearer ${VIEW_KEY}` && authorization !== `Bearer ${LINK_TOKEN}`) {
                    await route.fulfill({
                        status: 401,
                        headers,
                        body: JSON.stringify({ error: "Unauthorized" }),
                    });
                    return;
                }
            }

            await route.fulfill({
                status,
                headers,
                body: JSON.stringify(options.body ?? TABLE),
            });
        }
    );
}

test.describe("agent table page", () => {
    test("asks for a key, rejects a bad one and renders the table", async ({ page }) => {
        await mockTablesApi(page);

        await page.goto("/tables/test-table");
        await expect(page.getByTestId("table-key-gate")).toBeVisible();

        await page.getByTestId("table-key-input").fill("wrong-key");
        await page.getByTestId("table-key-submit").click();
        await expect(page.getByText("That key wasn't accepted")).toBeVisible();

        await page.getByTestId("table-key-input").fill(VIEW_KEY);
        await page.getByTestId("table-key-submit").click();

        await expect(page.getByTestId("table-title")).toHaveText("Deployment status");
        await expect(page.getByTestId("table-row")).toHaveCount(3);
        await expect(page.getByRole("link", { name: "https://example.com/api" }))
            .toHaveAttribute("href", "https://example.com/api");
        await expect(page.getByTestId("table-view").getByText("degrades <b>safely</b>")).toBeVisible();
        await expect(page.getByTestId("table-view").locator("td").nth(1)).toHaveClass(/text-right/);

        await page.reload();
        await expect(page.getByTestId("table-title")).toHaveText("Deployment status");
        await expect(page.getByTestId("table-key-gate")).toHaveCount(0);

        await page.getByTestId("table-forget-key").click();
        await expect(page.getByTestId("table-key-gate")).toBeVisible();
    });

    test("opens a tokenised link without asking for a key", async ({ page }) => {
        await mockTablesApi(page);

        await page.goto("/tables/test-table#token=test-link-token");

        await expect(page.getByTestId("table-key-gate")).toHaveCount(0);
        await expect(page.getByTestId("table-title")).toHaveText("Deployment status");
        expect(page.url()).toContain("#token=test-link-token");

        await page.reload();
        await expect(page.getByTestId("table-title")).toHaveText("Deployment status");
        await expect(page.getByTestId("table-key-gate")).toHaveCount(0);
    });

    test("falls back to the key gate when a link token is invalid", async ({ page }) => {
        await mockTablesApi(page);

        await page.goto("/tables/test-table#token=not-a-real-token");

        await expect(page.getByTestId("table-key-gate")).toBeVisible();
        await expect(page.getByText("This link is no longer valid")).toBeVisible();
        expect(page.url()).not.toContain("#token=");
    });

    test("shows the expired state for an expired table", async ({ page }) => {
        await mockTablesApi(page, { status: 410, body: { error: "Table has expired" } });

        await page.goto("/tables/test-table#token=test-link-token");

        await expect(page.getByTestId("table-expired")).toBeVisible();
        await expect(page.getByText("Tables are kept for 7 days")).toBeVisible();
    });

    test("shows the not-found state for an unknown table", async ({ page }) => {
        await mockTablesApi(page, { status: 404, body: { error: "Table not found" } });

        await page.goto("/tables/missing-table#token=test-link-token");

        await expect(page.getByTestId("table-error")).toBeVisible();
        await expect(page.getByText("Table not found")).toBeVisible();
    });
});

test.describe("agent table page on mobile", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("renders cards instead of a table", async ({ page }) => {
        await page.addInitScript(
            ([storageKey, key]) => window.localStorage.setItem(storageKey, key),
            ["blog.tables.view-key", VIEW_KEY]
        );
        await mockTablesApi(page);

        await page.goto("/tables/test-table");

        await expect(page.getByTestId("table-mobile-list")).toBeVisible();
        await expect(page.getByTestId("table-mobile-card")).toHaveCount(3);
        await expect(page.getByTestId("table-view")).toBeHidden();
    });
});

test.describe("agent table API integration", () => {
    const hermesKey = process.env.E2E_HERMES_KEY;

    test("creates a table and opens its tokenised link", async ({ page, request }) => {
        test.skip(hermesKey == null, "Set E2E_HERMES_KEY to run against the real API");

        if (hermesKey == null) {
            return;
        }

        const title = `E2E table ${Date.now()}`;
        const response = await request.post(`${API_ORIGIN}/tables`, {
            headers: {
                "Authorization": `Bearer ${hermesKey}`,
                "Content-Type": "application/json",
            },
            data: {
                title,
                columns: ["Service", "Status"],
                rows: [["api", "healthy"], ["web", "healthy"]],
            },
        });

        expect(response.status()).toBe(201);

        const { url } = await response.json() as { url: string };
        const target = new URL(url);

        expect(target.hash).toContain("#token=");

        await page.goto(`${target.pathname}${target.hash}`);

        await expect(page.getByTestId("table-key-gate")).toHaveCount(0);
        await expect(page.getByTestId("table-title")).toHaveText(title);
        await expect(page.getByTestId("table-row")).toHaveCount(2);
    });
});
