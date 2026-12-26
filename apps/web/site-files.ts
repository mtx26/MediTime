import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

const locales = path.resolve(import.meta.dirname, "../../packages/i18n/src/locales");
type Texts = { app: { name: string; description: string }; shortcuts: Record<"calendar" | "calendarShort" | "calendarDesc", string> };

/** Files made from the languages and the address of the site: manifests, robots.txt. The sitemap comes with the pages it names (`src/prerender.tsx`). */
export function siteFiles(site: string): Plugin {
  return {
    name: "site-files",
    apply: "build",
    generateBundle() {
      const emit = (fileName: string, source: string) => { this.emitFile({ type: "asset", fileName, source }); };
      const languages = fs.readdirSync(locales, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
      for (const lang of languages) {
        const { app, shortcuts } = JSON.parse(fs.readFileSync(path.join(locales, lang, "translation.json"), "utf8")) as Texts;
        const icon = (size: number) => ({ src: `/icons/icon-${size}.png`, type: "image/png", sizes: `${size}x${size}` });
        emit(`manifests/manifest-${lang}.json`, JSON.stringify({
          id: "/", name: app.name, short_name: app.name, description: app.description, lang, dir: "ltr",
          start_url: `/${lang}/login`, scope: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
          categories: ["health", "medical"], icons: [icon(192), icon(512)],
          shortcuts: [{ name: shortcuts.calendar, short_name: shortcuts.calendarShort, description: shortcuts.calendarDesc, url: `/${lang}/calendars`, icons: [icon(192)] }],
        }));
      }
      // Private pages are not blocked here: a robot must open them to read that they are not to be listed.
      emit("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
    },
  };
}
