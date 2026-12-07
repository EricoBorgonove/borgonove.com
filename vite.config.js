import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Contact form: Node server (npm run dev:server).
      "/api/contact": {
        target: "http://127.0.0.1:3000",
        changeOrigin: false,
      },
      // Blog and admin: PHP (npm run dev:api).
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
  },
})
