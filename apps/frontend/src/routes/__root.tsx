/// <reference types="vite/client" />
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouter,
} from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { t, useLanguage } from "@/lib/i18n";
import "@/styles/globals.css";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    head: () => ({
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: "Laundy" },
      ],
      links: [
        { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
        { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      ],
    }),
    component: RootComponent,
    notFoundComponent: NotFound,
  },
);

function RootComponent() {
  const language = useLanguage();
  const router = useRouter();
  const lastLanguage = useRef(language);

  // The titles of the pages are only made when a page is opened.
  useEffect(() => {
    if (lastLanguage.current !== language) {
      lastLanguage.current = language;
      void router.invalidate();
    }
  }, [language, router]);

  return (
    <RootDocument>
      <ReactQueryDevtools initialIsOpen={false} />
      <Outlet />
    </RootDocument>
  );
}

function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="text-3xl font-bold">{t("Page not found")}</h1>
      <a className="text-primary underline underline-offset-4" href="/">
        {t("Return home")}
      </a>
    </main>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  const language = useLanguage();

  return (
    <html lang={language}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
