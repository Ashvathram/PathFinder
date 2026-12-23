import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  // The API runs beside this server during development, and on the same site in production.
  server: { proxy: { '/api': 'http://127.0.0.1:5001' } },
  // Some tests search hundreds of maps, which can pass the usual 5 seconds on a busy computer.
  test: { include: ['src/**/*.test.ts'], testTimeout: 30_000 },
})
