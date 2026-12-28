// Build settings. The PWA plugin makes the app installable and saves it on the device for offline use.
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate', // a new version replaces the old one by itself
      injectRegister: false, // registered in src/main.tsx, which also checks for updates on every open
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Level Up',
        short_name: 'Level Up',
        description: 'My learning, projects, plans, jobs and gym in one place.',
        theme_color: '#3b6ef5',
        background_color: '#f6f7f9',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html', // any address opens the app, also offline
        globPatterns: ['**/*.{js,css,html,png,svg}'],
        clientsClaim: true, // the new version takes over open windows at once
        skipWaiting: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 800 }, // the database library is large; this is expected
})
