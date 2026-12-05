import { expect, test } from "@playwright/test";

test.describe("static pages", () => {
    test("about page", async ({ page }) => {
        await page.goto("/about");

        await expect(page.getByRole("heading", { name: "A little bit about me" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Past" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Present" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Future" })).toBeVisible();
        await expect(page.getByRole("img", { name: "Josh smiling on a bridge" })).toBeVisible();
    });

    test("experience page", async ({ page }) => {
        await page.goto("/experience");

        await expect(page.getByRole("heading", { name: "Experience" })).toBeVisible();
        await expect(page.getByText("Software Enginer @ Iventis")).toBeVisible();
        await expect(page.getByText("Planning Manager @ Expo2020")).toBeVisible();
        await expect(
            page.getByText("Studying Computer Science @ University of Lincoln"),
        ).toBeVisible();
    });
});
