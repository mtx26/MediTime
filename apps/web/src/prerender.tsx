import fs from "node:fs";
import path from "node:path";
import { enabledLanguageCodes } from "@meditime/config";
import { translationResources } from "@meditime/i18n";
import i18n from "i18next";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { initReactI18next } from "react-i18next";
import { Route, Routes, StaticRouter } from "react-router-dom";
import { headOf, type PublicPage, publicPages } from "./lib/head";
import Home from "./screens/Home";
import { Privacy, Terms } from "./screens/Legal";

/**
 * Run once by the build, after it: writes the public pages in every language (`dist/fr/home.html`),
 * with their head and their content, and the sitemap that names them. Search engines and the previews of shared links read them
 * without running the application, which takes over in a browser (`useTakeOver`).
 */
// The sign-in page is a form: its head is enough.
const contents: Partial<Record<PublicPage, ReactNode>> = { home: <Home />, privacy: <Privacy />, terms: <Terms /> };
const site = import.meta.env.VITE_SITE_URL ?? "", dist = path.resolve("dist");
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const shell = fs.readFileSync(path.join(dist, "index.html"), "utf8");
/** A page of the build changes at a known place, or the build stops: a silent miss would leave every page alike. */
function put(html: string, place: RegExp, text: string) {
  if (!place.test(html)) throw new Error(`index.html has no ${place}`);
  return html.replace(place, () => text);
}

await i18n.use(initReactI18next).init({ resources: translationResources, lng: "en", fallbackLng: "en", interpolation: { escapeValue: false } });
const urls: string[] = [];
for (const lang of enabledLanguageCodes) {
  await i18n.changeLanguage(lang);
  fs.mkdirSync(path.join(dist, lang), { recursive: true });
  for (const page of publicPages) {
    const { title, description, canonical, alternates } = headOf(`/${page}`, lang, site, i18n.t);
    const links = (tag: string) => alternates.map(([other, href]) => `<${tag} rel="alternate" hreflang="${other}" href="${href}" />`);
    urls.push(`<url><loc>${canonical}</loc>${links("xhtml:link").join("")}</url>`);
    let html = put(shell, /<html lang="[^"]*"/, `<html lang="${lang}"`);
    html = put(html, /<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`);
    html = put(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${escape(title)}" />`);
    html = put(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${escape(description)}" />`);
    html = put(html, /<\/head>/, [
      `<meta property="og:url" content="${canonical}" />`, `<meta property="og:locale" content="${lang}" />`,
      `<meta name="description" content="${escape(description)}" />`, `<meta name="robots" content="index,follow" />`,
      `<link rel="canonical" href="${canonical}" />`,
      ...links("link"), "</head>",
    ].join("\n"));
    const content = contents[page];
    if (content) {
      const markup = renderToStaticMarkup(<StaticRouter location={`/${lang}/${page}`}><Routes><Route path="/:lng/:page" element={content} /></Routes></StaticRouter>);
      html = put(html, /<div id="root"><\/div>/, `<div id="root"></div><div id="prerendered">${markup}</div>`);
    }
    fs.writeFileSync(path.join(dist, lang, `${page}.html`), html);
  }
}
fs.writeFileSync(path.join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`);
console.log(`prerendered ${enabledLanguageCodes.length * publicPages.length} pages`);
