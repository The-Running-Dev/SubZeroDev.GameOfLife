import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // The test build also carries the Classic campaigns that `test/rival.test.ts` writes.
  webServer: { command: "npm run build && npm run preview", url: "http://localhost:4173", reuseExistingServer: false, env: { VITE_TEST_CAMPAIGNS: "1" } },
  use: { baseURL: "http://localhost:4173" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
});
