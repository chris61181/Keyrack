import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'none'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

/**
 * Injects a strict Content-Security-Policy meta tag into production builds
 * (dist/index.html) while keeping Vite dev-server HMR working locally.
 */
function strictProductionCspPlugin(): Plugin {
  return {
    name: 'keyrack-strict-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const metaTag = `<meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />`;
      return html.replace('<!-- KEYRACK_PRODUCTION_CSP -->', metaTag);
    },
  };
}

export default defineConfig({
  base: '/Keyrack/',
  plugins: [
    react(),
    tailwindcss(),
    strictProductionCspPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: [
        'icons/favicon.svg',
        'icons/apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/maskable-512.png',
      ],
      manifest: {
        name: 'Keyrack',
        short_name: 'Keyrack',
        description:
          'Zero-server, local-first encrypted vault for API keys, PATs, and SSH keypairs.',
        start_url: '/Keyrack/',
        scope: '/Keyrack/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#0A0B0E',
        background_color: '#0A0B0E',
        icons: [
          {
            src: '/Keyrack/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/Keyrack/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/Keyrack/icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: '/Keyrack/index.html',
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
