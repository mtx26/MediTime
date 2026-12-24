import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { queryClient } from "@/lib/client";
import "./i18n";
import "./index.css";
import Root from "./Root";

document.documentElement.classList.toggle("dark", localStorage.getItem("theme") === "dark");

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <Root />
    <Toaster position="bottom-right" closeButton />
  </QueryClientProvider>,
);
