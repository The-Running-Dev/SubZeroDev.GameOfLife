import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  webServer: { command: "npm run build && npm run preview", url: "http://localhost:4173", reuseExistingServer: false },
  use: {
    baseURL: "http://localhost:4173",
    // The suites read the text screens. The pixel looks have their own, which clears this.
    storageState: { cookies: [], origins: [{ origin: "http://localhost:4173", localStorage: [{ name: "goose.ui.skin.v1", value: "standard" }] }] },
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
});
