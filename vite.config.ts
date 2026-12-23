import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  // The API runs beside this server during development, and on the same site in production.
  server: { proxy: { '/api': 'http://127.0.0.1:5001' } },
  test: { include: ['src/**/*.test.ts'] },
})
