import { defineConfig, devices } from "@playwright/test";

if (process.env.MEAL_NOTE_LOCAL !== "e2e") {
  throw new Error("Run npm run test:e2e to provision a dedicated test database.");
}

const baseURL = "http://127.0.0.1:3101";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } } : {}),
  },
  webServer: {
    command: "npm run dev -- -H 127.0.0.1 -p 3101",
    url: baseURL + "/login",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
