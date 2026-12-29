import { defineConfig } from "@playwright/test";

/** Drives the real Windows application (a test build) and, for comparison, the same web build. */
export default defineConfig({
  testDir: "e2e-windows",
  workers: 1,
  timeout: 120_000,
  webServer: { command: "npm run preview", url: "http://localhost:4173", reuseExistingServer: false },
});
