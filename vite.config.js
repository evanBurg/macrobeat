import { defineConfig, loadEnv, transformWithOxc } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// The client keeps its .js extension for files that contain JSX.
const jsxInJs = {
  name: "jsx-in-js",
  enforce: "pre",
  transform(code, id) {
    if (/src[\\/]client[\\/].*\.js$/.test(id.split("?")[0])) return transformWithOxc(code, id, { lang: "jsx" });
  }
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = `http://localhost:${env.PORT || 5000}`;

  return {
    optimizeDeps: { rolldownOptions: { moduleTypes: { ".js": "jsx" } } },
    plugins: [
      jsxInJs,
      react(),
      // Network-first for page loads so a new build is never hidden behind a stale cached shell.
      VitePWA({
        registerType: "autoUpdate",
        manifest: false, // public/manifest.json is used as-is
        workbox: {
          globPatterns: ["**/*.{js,css,png,svg,woff2}"],
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: ({ request }) => request.mode === "navigate",
              handler: "NetworkFirst",
              options: { cacheName: "pages", networkTimeoutSeconds: 3 }
            }
          ]
        }
      })
    ],
    server: {
      host: true,
      proxy: {
        "/api": target,
        "/media": target,
        "/socket.io": { target, ws: true }
      }
    },
    build: { outDir: "dist", emptyOutDir: true }
  };
});
