import process from "node:process";
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The Node server (npm run dev:server). The browser tests point this at
// their own API server (tests/support/e2e-api-server.mjs).
const apiTarget = process.env.API_PROXY_TARGET || "http://127.0.0.1:3000";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Contact, blog and admin APIs: Node server (npm run dev:server).
      "/api": {
        target: apiTarget,
        changeOrigin: false,
      },
      "/sitemap-blog.xml": {
        target: apiTarget,
        changeOrigin: false,
      },
    },
  },
})
