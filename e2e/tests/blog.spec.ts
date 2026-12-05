import { expect, test } from "@playwright/test";

const postTitles = [
    "Reducing social media",
    "Back to express",
    "Into the Infrastructure",
    "Creation of my blog",
    "A quick intro to the blog!",
];

test.describe("blog", () => {
    test("lists all posts", async ({ page }) => {
        await page.goto("/blog");

        await expect(page.getByRole("heading", { name: "Latest blog posts" })).toBeVisible();

        for (const title of postTitles) {
            await expect(page.getByRole("heading", { name: title })).toBeVisible();
        }
    });

    test("opens a post and renders its content and images", async ({ page }) => {
        await page.goto("/blog");

        await page.getByRole("button", { name: /Reducing social media/ }).click();

        await expect(page).toHaveURL(/\/blog\/[0-9a-f-]+$/);
        await expect(page.getByRole("heading", { name: "Reducing social media" })).toBeVisible();
        await expect(page.getByText("This post is going to be less tech centric")).toBeVisible();

        const image = page.getByRole("img", { name: "twitter and reddit" });
        await expect(image).toBeVisible();
        await expect
            .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
            .toBeGreaterThan(0);
    });

    test("browser back returns to the post list", async ({ page }) => {
        await page.goto("/blog");

        await page.getByRole("button", { name: /Back to express/ }).click();
        await expect(page.getByRole("heading", { name: "Back to express" })).toBeVisible();

        await page.goBack();

        await expect(page).toHaveURL(/\/blog$/);
        await expect(page.getByRole("heading", { name: "Latest blog posts" })).toBeVisible();
    });
});
