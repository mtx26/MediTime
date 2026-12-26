import { QueryClientProvider } from "@tanstack/react-query";
import { Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { queryClient } from "@/lib/client";
import { startTheme } from "@/lib/theme";
import { ready } from "./i18n";
import { preloadPages } from "./lib/pages";
import "./index.css";
import Root from "./Root";

startTheme();
preloadPages();

// A file of the version that was open, gone since an update of the site: the new version has its own. Once, in case it is the network.
addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("reloaded"));
  if (Date.now() - last < 60_000) return;
  event.preventDefault();
  sessionStorage.setItem("reloaded", String(Date.now()));
  location.reload();
});

await ready;

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <Suspense><Root /></Suspense>
    <Toaster position="bottom-right" closeButton />
  </QueryClientProvider>,
);
