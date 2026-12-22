import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages liefert die App unter /<Repository-Name>/ aus.
const base = '/kanada-trip/';
// GitHub Pages kennt keine eigenen HTTP-Header, darum steht die CSP im HTML (nur im Build).
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tile.openstreetmap.org; connect-src 'self' https://ujmnusmwdcxbrhcbobzf.supabase.co https://api.open-meteo.com https://api.frankfurter.dev https://nominatim.openstreetmap.org https://tile.openstreetmap.org; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";

export default defineConfig({
  base,
  plugins: [
    react(),
    { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' }] },
    VitePWA({
      // «prompt» statt «autoUpdate»: ein Update darf kein halb ausgefülltes Formular verwerfen.
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['apple-touch-icon.png', 'favicon.svg', 'manifest-ios.webmanifest'],
      manifest: {
        name: 'Kanada-Reise',
        short_name: 'Kanada',
        description: 'Gemeinsamer Reiseplan',
        lang: 'de-CH',
        id: base,
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#edf2f4',
        theme_color: '#edf2f4',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true, // schon beim ersten Besuch Kacheln zwischenspeichern
        runtimeCaching: [
          {
            // Nur bereits angesehene Kacheln; kein Massen-Download (OSM-Nutzungsregeln).
            urlPattern: ({ url }) => url.hostname === 'tile.openstreetmap.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-kacheln',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 14, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
