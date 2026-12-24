import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

const locales = path.resolve(import.meta.dirname, "../../packages/i18n/src/locales");
type Texts = { app: { name: string; description: string }; shortcuts: Record<"calendar" | "calendarShort" | "calendarDesc", string> };

/** What search engines may list. Everything else belongs to an account or to a private link. */
const publicPages = ["home", "login", "privacy", "terms"];

/** Files made from the languages and the address of the site: manifests, sitemap, robots.txt. */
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
          start_url: `/${lang}/home`, scope: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
          categories: ["health", "medical"], icons: [icon(192), icon(512)],
          shortcuts: [{ name: shortcuts.calendar, short_name: shortcuts.calendarShort, description: shortcuts.calendarDesc, url: `/${lang}/calendars`, icons: [icon(192)] }],
        }));
      }
      const urls = publicPages.flatMap((page) => languages.map((lang) => {
        const others = languages.map((other) => `<xhtml:link rel="alternate" hreflang="${other}" href="${site}/${other}/${page}"/>`).join("");
        return `<url><loc>${site}/${lang}/${page}</loc>${others}</url>`;
      }));
      emit("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`);
      // Private pages are not blocked here: a robot must open them to read that they are not to be listed.
      emit("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
    },
  };
}
