import { useEffect, useLayoutEffect } from "react";
import { useTranslation } from "react-i18next";
import { headOf } from "./head";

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
    const head = headOf(path, language, import.meta.env.VITE_SITE_URL || location.origin, t);
    document.documentElement.lang = language;
    document.title = head.title;
    set("meta", ["name", "description"], { content: head.description });
    set("meta", ["name", "robots"], { content: head.listed ? "index,follow" : "noindex" });
    set("link", ["rel", "manifest"], { href: `/manifests/manifest-${language}.json` });
    set("link", ["rel", "canonical"], { href: head.canonical });
    for (const [lang, href] of head.alternates) set("link", ["hreflang", lang], { rel: "alternate", href });
  }, [t, language, path]);
}

/** Takes away the page written ahead (`prerender.tsx`) once the application has the real one to show, before it is painted. */
export function useTakeOver(ready = true) {
  useLayoutEffect(() => { if (ready) document.getElementById("prerendered")?.remove(); }, [ready]);
}
