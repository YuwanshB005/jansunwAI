import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import proxy from '../local-proxy.mjs'
import tailwindcss from '@tailwindcss/vite'


// https://vite.dev/config/
export default defineConfig({
  plugins: [react(),tailwindcss()],
  server: { proxy },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
  },
})
