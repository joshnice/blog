import { devices, expect, test } from "@playwright/test";

test.use({ ...devices["Pixel 7"] });

test.describe("mobile navigation", () => {
    test("opens the menu and navigates", async ({ page }) => {
        await page.goto("/");

        await expect(page.getByRole("button", { name: "Blog", exact: true })).toBeHidden();

        await page.getByRole("button", { name: "Open menu" }).click();

        await expect(page).toHaveURL(/\/menu$/);
        await page.getByRole("button", { name: "Blog", exact: true }).last().click();

        await expect(page).toHaveURL(/\/blog$/);
        await expect(page.getByRole("heading", { name: "Latest blog posts" })).toBeVisible();
    });
});
