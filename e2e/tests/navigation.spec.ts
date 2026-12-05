import { expect, test } from "@playwright/test";

const pages = [
    { button: "About", path: "/about", heading: "A little bit about me" },
    { button: "Blog", path: "/blog", heading: "Latest blog posts" },
    { button: "Experience", path: "/experience", heading: "Experience" },
    { button: "Projects", path: "/projects", heading: "Projects" },
];

test.describe("navigation", () => {
    test("the header logo returns home", async ({ page }) => {
        await page.goto("/about");

        await page.getByRole("button", { name: "Josh Nice" }).click();

        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByRole("heading", { name: "Hi, I'm Josh!" })).toBeVisible();
    });

    for (const navPage of pages) {
        test(`navigates to ${navPage.button}`, async ({ page }) => {
            await page.goto("/");

            await page.getByRole("button", { name: navPage.button, exact: true }).click();

            await expect(page).toHaveURL(new RegExp(`${navPage.path}$`));
            await expect(page.getByRole("heading", { name: navPage.heading })).toBeVisible();
        });
    }
});
