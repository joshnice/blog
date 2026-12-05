import { expect, test } from "@playwright/test";

test.describe("home", () => {
    test("shows the intro and navigation", async ({ page }) => {
        await page.goto("/");

        await expect(page.getByRole("heading", { name: "Hi, I'm Josh!" })).toBeVisible();
        await expect(page.getByText("I am a 25 year old software engineer")).toBeVisible();
        await expect(page.getByRole("button", { name: "Josh Nice" })).toBeVisible();
        await expect(page.getByRole("button", { name: "About", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Blog", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Experience", exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Projects", exact: true })).toBeVisible();
    });

    test("shows the social links", async ({ page }) => {
        await page.goto("/");

        await expect(page.locator('a[href="https://github.com/joshnice"]')).toBeVisible();
        await expect(
            page.locator('a[href="https://www.linkedin.com/in/josh-nice-496a71162/"]'),
        ).toBeVisible();
        await expect(page.locator('a[href="https://twitter.com/joshnicee"]')).toBeVisible();
    });
});
