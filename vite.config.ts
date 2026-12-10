import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Marque du site (VITE_BRAND = "meeting" pour le site Jöro Meeting ; Living par défaut).
  const isMeeting = (process.env.VITE_BRAND ?? loadEnv(mode, process.cwd(), "VITE_").VITE_BRAND) === "meeting";
  const brandName = isMeeting ? "Jöro Meeting" : "Jöro Living";
  const brandDescription = isMeeting
    ? "Digital welcome booklet for Jöro Meeting event spaces in Paris."
    : "Digital welcome booklet for Jöro Living apartment in Paris.";
  // Titre, description et partage : Meeting n'a pas encore d'image de partage ni de domaine (balises retirées).
  const brandHtml = {
    name: "brand-html",
    transformIndexHtml(html: string) {
      if (!isMeeting) return html;
      return html
        .replace(/Jöro Living - Welcome Book/g, "Jöro Meeting - Welcome Book")
        .replace(/Digital welcome booklet for Jöro Living apartment in Paris\./g, brandDescription)
        .replace(/\s*<meta (property="og:image"|name="twitter:image") [^>]*>/g, "");
    },
  };
  return {
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    brandHtml,
    mode === "development" && componentTagger(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: null,
      devOptions: { enabled: false },
      filename: "sw.js",
      manifest: {
        name: brandName,
        short_name: "Jöro",
        description: brandDescription,
        theme_color: "#2E3F3E",
        background_color: "#0F172A",
        display: "standalone",
        scope: "/",
        start_url: "/",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/~oauth/],
        runtimeCaching: [
          {
            // Authenticated building data (Wi-Fi, entry codes, name). Network-first
            // so codes stay fresh online, with a cache fallback so guests keep
            // access to them offline. Must precede the broad same-origin rule below.
            urlPattern: ({ url }: { url: URL }) => url.pathname === "/api/building",
            handler: "NetworkFirst",
            options: {
              cacheName: "building-data",
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 5, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            // Tout le reste de /api (admin-check, building-admin, grants…) ne doit
            // JAMAIS être mis en cache : sinon la règle CacheFirst plus bas servirait
            // pour 30 jours une vieille réponse (admin « non connecté », liste périmée).
            urlPattern: ({ url }: { url: URL }) =>
              url.pathname.startsWith("/api/") && url.pathname !== "/api/building",
            handler: "NetworkOnly",
          },
          {
            urlPattern: ({ request }: { request: Request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "pages",
              expiration: { maxEntries: 50 },
            },
          },
          {
            urlPattern: ({ request }: { request: Request }) =>
              request.destination === "style" ||
              request.destination === "script" ||
              request.destination === "worker",
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "assets",
            },
          },
          {
            urlPattern: ({ request, url }: { request: Request; url: URL }) =>
              url.origin === (globalThis as unknown as { location: Location }).location.origin &&
              request.destination !== "document",
            handler: "CacheFirst",
            options: {
              cacheName: "static",
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
};
});
