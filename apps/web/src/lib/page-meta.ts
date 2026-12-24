import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { enabledLanguageCodes } from "@meditime/config";
import { DEFAULT_LANG } from "@meditime/constants";

/** What search engines may list; the same pages as in the sitemap (`site-files.ts`). */
const publicPages = ["", "/", "/home", "/login", "/privacy", "/terms"];

function set(tag: "meta" | "link", key: [string, string], attributes: Record<string, string>) {
  const found = document.head.querySelector(`${tag}[${key[0]}="${key[1]}"]`);
  const element = found ?? document.head.appendChild(document.createElement(tag));
  for (const [name, value] of Object.entries({ [key[0]]: key[1], ...attributes })) element.setAttribute(name, value);
}

/** Head of the page: its language, its title, and what search engines may do with it. `path` comes without the language. */
export function usePageMeta(path: string) {
  const { t, i18n } = useTranslation();
  const { language } = i18n;
  useEffect(() => {
    const listed = publicPages.includes(path);
    const address = (lang: string) => `${location.origin}/${lang}${path}`;
    document.documentElement.lang = language;
    document.title = t(listed ? "home_meta.title" : "app.name");
    set("meta", ["name", "description"], { content: t("home_meta.description") });
    set("meta", ["name", "robots"], { content: listed ? "index,follow" : "noindex" });
    set("link", ["rel", "manifest"], { href: `/manifests/manifest-${language}.json` });
    set("link", ["rel", "canonical"], { href: address(language) });
    for (const lang of enabledLanguageCodes) set("link", ["hreflang", lang], { rel: "alternate", href: address(lang) });
    set("link", ["hreflang", "x-default"], { rel: "alternate", href: address(DEFAULT_LANG) });
  }, [t, language, path]);
}
