import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { siteFiles } from "./site-files";

export default defineConfig(({ mode }) => {
  // Also read by index.html, for the previews shown when the site is shared.
  const site = (process.env.VITE_SITE_URL ??= loadEnv(mode, import.meta.dirname).VITE_SITE_URL ?? "https://meditime-app.com");
  return {
    plugins: [react(), tailwindcss(), siteFiles(site)],
    resolve: {
      // The workspace root holds the React version pinned by the mobile app: without this,
      // shared packages would load that second copy and hooks would fail.
      dedupe: ["react", "react-dom"],
      alias: { "@": path.resolve(import.meta.dirname, "src") },
    },
    build: { rollupOptions: { output: { manualChunks: { vendor: ["react", "react-dom", "react-router-dom"] } } } },
    // 3000 is the API; this is the origin its .env.example trusts.
    server: { port: 5173 },
  };
});
