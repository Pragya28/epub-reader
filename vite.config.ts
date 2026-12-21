/// <reference types="vitest" />

import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import svgr from "vite-plugin-svgr";
import path from "path";
import { readFileSync } from "fs";
import { devApi } from "./backend/dev/vite-dev-api";

const { version: appVersion } = JSON.parse(
  readFileSync(path.resolve(__dirname, "package.json"), "utf-8"),
);

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  plugins: [
    react(),
    tailwindcss(),
    svgr(),
    devApi(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "apple-touch-icon.png"],
      manifest: {
        name: "Librune",
        short_name: "Librune",
        description: "A local-first EPUB reader",
        start_url: "/",
        display: "standalone",
        background_color: "#fff9ee",
        theme_color: "#695d4a",
        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icon-192-maskable.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icon-512-maskable.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // App shell + static assets only. EPUB files and covers already
        // live in IndexedDB (see book-repository.ts / cover-cache.ts) —
        // they must NOT be precached or duplicated into the SW cache.
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff,woff2}"],
        navigateFallback: "/index.html",
        // ponytail: Workbox owns cache versioning/cleanup — autoUpdate
        // regenerates the precache manifest per build and this drops the
        // previous build's caches. No hand-rolled cache logic needed.
        cleanupOutdatedCaches: true,
        // Fonts are fetched cross-origin from Google Fonts at runtime —
        // cache them so the reader still renders offline after first load.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "google-fonts-stylesheets" },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-webfonts",
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: {
        enabled: false, // flip to true locally if you need to test SW behavior in dev
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@contracts": path.resolve(__dirname, "./contracts"),
    },
  },
  build: {
    // scripts/check-bundle-size.mjs is the real budget guard now — silence
    // Vite's fixed 500 kB nag so the two don't disagree on every build.
    chunkSizeWarningLimit: 900,
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/tests/setup.ts",
    css: true,
    // importBook now also builds a search index (a second full EPUB parse),
    // so tests that import a fixture need more than the 5s default,
    // especially under the CPU contention of a full pre-commit test run.
    testTimeout: 90000,
    // e2e/ holds Playwright specs (run via `pnpm test:e2e`), not Vitest
    // ones — Playwright's own `test()` throws when Vitest picks it up,
    // since it matches Vitest's default *.spec.ts glob too.
    exclude: [...configDefaults.exclude, "e2e/**"],
    /* JSZip's async DEFLATE worker chain (used by epub.service.ts to unzip
       real .epub fixtures) intermittently throws an unhandled exception
       ("reading 'uint8array'") on CPU-starved CI runners, attributed to
       whatever test file happens to be running when the stray callback
       fires minutes later — never the same run twice, and every test's own
       assertions still pass (confirmed: 740/740 both on a run that failed
       this way and one that didn't, same commit). Vitest still reports it
       as a failed run by default; this opts out of that for genuinely
       unhandled errors that don't correspond to a real assertion failure. */
    dangerouslyIgnoreUnhandledErrors: true,
  },
});
