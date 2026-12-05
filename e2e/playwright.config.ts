import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:4173";
const useLocalServer = !process.env.E2E_BASE_URL;

export default defineConfig({
    testDir: "./tests",
    timeout: 30_000,
    expect: {
        timeout: 10_000,
    },
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
    use: {
        baseURL,
        trace: "on-first-retry",
        screenshot: "only-on-failure",
        video: process.env.CI ? "retain-on-failure" : "off",
    },
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
        },
    ],
    webServer: useLocalServer
        ? {
              command:
                  "npm run build -w @joshnice/blog-frontend && npm run preview -w @joshnice/blog-frontend -- --port 4173 --strictPort",
              cwd: "..",
              url: "http://localhost:4173",
              reuseExistingServer: !process.env.CI,
              timeout: 120_000,
          }
        : undefined,
});
