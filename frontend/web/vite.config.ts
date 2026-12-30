import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { landingStart } from './build-plugins/landing-start.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), landingStart()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  build: {
    // three.js can't be split up. It only loads on the landing page, after the first paint. This is about 185 KB compressed, the most it should be.
    chunkSizeWarningLimit: 680,
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks stay cached across app deploys.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'router-query', test: /node_modules[\\/](react-router|@tanstack)[\\/]/ },
            { name: 'radix', test: /node_modules[\\/](radix-ui|@radix-ui)[\\/]/ },
            { name: 'date', test: /node_modules[\\/](date-fns|react-day-picker)[\\/]/ },
          ],
        },
      },
    },
  },
})
