import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Only copy true static assets (images, favicon) — NOT the source files in public/
  publicDir: 'static',
  build: {
    rollupOptions: {
      output: {
        // Split heavy vendor libs into separate chunks so they:
        //  1. Load in parallel with the app bundle (faster TTI on cold loads)
        //  2. Cache independently — bumping app code doesn't invalidate vendor
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'firebase':     ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/app-check', 'firebase/analytics'],
          'recharts':     ['recharts'],
          'lucide':       ['lucide-react'],
        },
      },
    },
  },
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
