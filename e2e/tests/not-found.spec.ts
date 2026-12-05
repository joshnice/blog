import { expect, test } from "@playwright/test";

test("unknown routes show the fallback page", async ({ page }) => {
    await page.goto("/this-route-does-not-exist");

    await expect(page.getByText("Oops something has gone wrong!")).toBeVisible();
});
