import fs from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { siteFiles } from "./site-files";

export default defineConfig(({ mode, isSsrBuild }) => {
  // Also read by index.html, for the previews shown when the site is shared.
  const site = (process.env.VITE_SITE_URL ??= loadEnv(mode, import.meta.dirname).VITE_SITE_URL ?? "https://meditime-app.com");
  // The version of the repository, shown in the settings.
  process.env.VITE_APP_VERSION = (JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../package.json"), "utf8")) as { version: string }).version;
  return {
    plugins: [react(), tailwindcss(), ...(isSsrBuild ? [] : [siteFiles(site)])],
    resolve: {
      // The workspace root holds the React version pinned by the mobile app: without this,
      // shared packages would load that second copy and hooks would fail.
      dedupe: ["react", "react-dom"],
      alias: { "@": path.resolve(import.meta.dirname, "src") },
    },
    // The second build only makes the script that writes the public pages ahead (`src/prerender.tsx`).
    build: isSsrBuild ? { copyPublicDir: false } : { manifest: true, rollupOptions: { output: { manualChunks: { vendor: ["react", "react-dom", "react-router-dom"] } } } },
    // All in the script: Node would find the other React of the workspace (see `dedupe`).
    ssr: { noExternal: true },
    // 3000 is the API; this is the origin its .env.example trusts.
    server: { port: 5173 },
  };
});
