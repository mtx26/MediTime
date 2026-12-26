import { enabledLanguageCodes } from "@meditime/config";
import { DEFAULT_LANG } from "@meditime/constants";

/** The pages search engines may list, each written ahead in every language (`prerender.tsx`) and named in the sitemap. */
export const publicPages = ["home", "login", "privacy", "terms"] as const;
export type PublicPage = (typeof publicPages)[number];

/** The texts of a page in the results of a search and in the preview of a shared link. */
const texts: Record<PublicPage, { title: (t: (key: string) => string) => string; description: string }> = {
  home: { title: (t) => `MediTime – ${t("landing.title")}`, description: "landing.text" },
  login: { title: (t) => `${t("login")} – MediTime`, description: "landing.text" },
  privacy: { title: (t) => t("privacy.title"), description: "privacy.section3.no_ads" },
  terms: { title: (t) => t("terms.title"), description: "terms.section5.p1" },
};

/**
 * What the head of a page says. `path` comes without the language, `site` is the address of the
 * site: always the real one, so that a copy of it elsewhere (a test server) is not taken for another.
 */
export function headOf(path: string, language: string, site: string, t: (key: string) => string) {
  // `/fr` shows the same page as `/fr/home`: one address for both.
  const name = path.replace(/^\/|\/$/g, "") || "home";
  const page = publicPages.find((known) => known === name);
  const address = (lang: string) => `${site}/${lang}/${name}`;
  return {
    title: page ? texts[page].title(t) : t("app.name"),
    description: t(texts[page ?? "home"].description),
    listed: !!page,
    canonical: address(language),
    alternates: [...enabledLanguageCodes.map((lang) => [lang, address(lang)] as const), ["x-default", address(DEFAULT_LANG)] as const],
  };
}
