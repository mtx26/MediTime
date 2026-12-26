import fs from "node:fs";
import path from "node:path";
import { enabledLanguageCodes } from "@meditime/config";
import { translationResources } from "@meditime/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18n from "i18next";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { initReactI18next } from "react-i18next";
import { Route, Routes, StaticRouter } from "react-router-dom";
import { headOf, type PublicPage, publicPages } from "./lib/head";
import Home from "./screens/Home";
import { Privacy, Terms } from "./screens/Legal";
import SignIn from "./screens/SignIn";

/**
 * Run once by the build, after it: writes the public pages in every language (`dist/fr/home.html`),
 * with their head and their content, and the sitemap that names them. Search engines and the previews of shared links read them
 * without running the application, which takes over in a browser (`useTakeOver`).
 */
const contents: Record<PublicPage, ReactNode> = { home: <Home />, login: <SignIn />, privacy: <Privacy />, terms: <Terms /> };
// The sign-in page names its own address for the way back.
Object.assign(globalThis, { location: { origin: "" } });
const noQueries = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
const site = import.meta.env.VITE_SITE_URL ?? "", dist = path.resolve("dist");
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const shell = fs.readFileSync(path.join(dist, "index.html"), "utf8");
// Which file of the build came from which source: said once, then not served.
const manifestFile = path.join(dist, ".vite", "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as Record<string, { file: string }>;
const [, font] = Object.entries(manifest).find(([source]) => source.endsWith("inter-latin-wght-normal.woff2")) ?? [];
if (!font) throw new Error("the build has no font");
const textsOf = (lang: string) => {
  const [, texts] = Object.entries(manifest).find(([source]) => source.endsWith(`/locales/${lang}/translation.json`)) ?? [];
  if (!texts) throw new Error(`the build has no texts in ${lang}`);
  return `/${texts.file}`;
};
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
      // Asked for with the application, not after it.
      `<link rel="modulepreload" crossorigin href="${textsOf(lang)}" />`,
      `<link rel="preload" as="font" type="font/woff2" crossorigin href="/${font.file}" />`,
      ...links("link"), "</head>",
    ].join("\n"));
    const markup = renderToStaticMarkup(
      <QueryClientProvider client={noQueries}><StaticRouter location={`/${lang}/${page}`}><Routes><Route path="/:lng/:page" element={contents[page]} /></Routes></StaticRouter></QueryClientProvider>,
    );
    // What would be typed in the form before the application takes over would be lost: it waits for it.
    html = put(html, /<div id="root"><\/div>/, `<div id="root"></div><div id="prerendered"${page === "login" ? " inert" : ""}>${markup}</div>`);
    fs.writeFileSync(path.join(dist, lang, `${page}.html`), html);
  }
}
fs.writeFileSync(path.join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`);
fs.rmSync(path.dirname(manifestFile), { recursive: true });
console.log(`prerendered ${enabledLanguageCodes.length * publicPages.length} pages`);
