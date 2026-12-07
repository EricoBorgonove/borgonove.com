import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  workers: 2,
  timeout: 120_000,
  use: { baseURL: "http://127.0.0.1:5173", browserName: "chromium", screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: [
    {
      // Blog/admin API with an in-memory database and a test admin user.
      command: "node tests/support/e2e-api-server.mjs",
      url: "http://127.0.0.1:3100/healthz",
      reuseExistingServer: true,
    },
    {
      command: "npm run dev -- --host 127.0.0.1 --port 5173 --strictPort",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: true,
      env: { API_PROXY_TARGET: "http://127.0.0.1:3100" },
    },
  ],
});
