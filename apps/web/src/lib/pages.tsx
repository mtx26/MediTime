import { type ComponentProps, type ComponentType, use } from "react";
import { publicPages } from "./head";

type Pages = typeof import("@/pages");

let pages: Pages | undefined, loading: Promise<Pages> | undefined;
const load = () => (loading ??= import("@/pages").then((loaded) => (pages = loaded)));

/** Asks for the pages of an account at once when the address is one of them, and otherwise as soon as the page shown is: they are there once signed in. */
export function preloadPages() {
  const [, , name = ""] = location.pathname.split("/");
  if (name && !publicPages.some((page) => page === name)) void load();
  else if ("requestIdleCallback" in window) requestIdleCallback(() => void load(), { timeout: 4000 });
  else setTimeout(() => void load(), 1500);
}

/** A page of the second file. Once it is there, pages follow each other without an empty moment in between. */
export function Page<Name extends keyof Pages>({ name, ...props }: { name: Name } & ComponentProps<Pages[Name]>) {
  const Shown = (pages ?? use(load()))[name] as ComponentType<object>;
  return <Shown {...props} />;
}
