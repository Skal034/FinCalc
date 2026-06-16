import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Only copy true static assets (images, favicon) — NOT the source files in public/
  publicDir: 'static',
  server: {
    port: 8080,
    open: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5001/finappcalc/us-central1/api',
        changeOrigin: true,
      }
    }
  }
})
