import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  workers: 2,
  timeout: 120_000,
  use: { baseURL: "http://127.0.0.1:5173", browserName: "chromium", screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: [
    {
      command: "npm run dev -- --host 127.0.0.1 --port 5173 --strictPort",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: true,
    },
    {
      // Same app with a Turnstile site key (Cloudflare's public test key),
      // for tests/browser/turnstile.spec.js. The Cloudflare script is mocked.
      command: "npm run dev -- --host 127.0.0.1 --port 5174 --strictPort",
      url: "http://127.0.0.1:5174",
      reuseExistingServer: true,
      env: { VITE_TURNSTILE_SITE_KEY: "1x00000000000000000000AA" },
    },
  ],
});
