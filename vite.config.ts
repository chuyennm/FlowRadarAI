import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the project at https://<user>.github.io/FlowRadarAI/
const base = process.env.BASE_PATH ?? '/FlowRadarAI/';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'FlowRadar AI – Radar Dòng Tiền Toàn Cầu',
        short_name: 'FlowRadar',
        description:
          'Tiền mặt là Vua hay dòng tiền đang chảy vào đâu? Radar thanh khoản toàn cầu: DXY, Lợi suất, VIX, Chứng khoán 3 châu lục, Vàng, Dầu, Crypto + AI Gemini.',
        lang: 'vi',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'portrait',
        background_color: '#0B0F19',
        theme_color: '#0B0F19',
        categories: ['finance', 'news', 'productivity'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Nhận định AI', short_name: 'AI', url: `${base}#ai` },
          { name: 'Bảng thị trường', short_name: 'Thị trường', url: `${base}#markets` },
          { name: 'Phân tích Vàng', short_name: 'Vàng', url: `${base}#gold` },
          { name: 'Biểu đồ liên thị trường', short_name: 'Biểu đồ', url: `${base}#chart` },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Server-built market snapshot: always try network first, fall back to cache offline
            urlPattern: ({ url }) => /\/data\/(snapshot|gold|gold-funds|history|fed|chart-1[dh](-ohlc)?)\.json$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'flowradar-snapshot',
              networkTimeoutSeconds: 6,
              expiration: { maxEntries: 20, maxAgeSeconds: 7 * 24 * 3600 },
            },
          },
          {
            urlPattern: ({ url }) =>
              url.hostname === 'api.coingecko.com' || url.hostname === 'api.gold-api.com',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'flowradar-live',
              networkTimeoutSeconds: 6,
              expiration: { maxEntries: 20, maxAgeSeconds: 24 * 3600 },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
});
