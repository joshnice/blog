import { expect, test } from "@playwright/test";

test.describe("projects", () => {
    test("lists projects", async ({ page }) => {
        await page.goto("/projects");

        await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
        await expect(page.getByRole("button", { name: "joshliamnice" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Castle Damp & Timber" })).toBeVisible();
    });

    test("opens the blog project", async ({ page }) => {
        await page.goto("/projects");

        await page.getByRole("button", { name: "joshliamnice" }).click();

        await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
        await expect(
            page.getByRole("heading", { name: "joshliamnice - blog & website" }),
        ).toBeVisible();
        await expect(page.getByRole("heading", { name: "About & Motivation" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Stack" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Features" })).toBeVisible();
        await expect(page.getByText("react", { exact: true })).toBeVisible();
    });

    test("opens the Castle Damp and Timber project", async ({ page }) => {
        await page.goto("/projects");

        await page.getByRole("button", { name: "Castle Damp & Timber" }).click();

        await expect(page.getByRole("heading", { name: "Castle Damp and Timber" })).toBeVisible();
        await expect(page.getByText("vanilla HTML, CSS and JavaScript")).toBeVisible();
    });
});
