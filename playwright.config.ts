import { defineConfig, devices } from "@playwright/test";

/*
  Testlar production yiğilmasida, öz bazasida yuradi (tests/e2e/server.ts).
  Ishlab turgan tizim va uning ma'lumotiga tegmaydi.
*/
const PORT = 3210;

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    timezoneId: "Asia/Tashkent",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "login", testMatch: /login\.setup\.ts/ },
    { name: "e2e", testMatch: /\.spec\.ts/, dependencies: ["login"] },
    ...(process.env.SCREENSHOTS
      ? [{ name: "screenshots", testMatch: /\.shots\.ts/, dependencies: ["login"] }]
      : []),
  ],
  webServer: {
    command: "tsx tests/e2e/server.ts",
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 90_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    stdout: "pipe",
  },
});
