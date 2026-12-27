import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { Loading } from "./components/brand/loading";
import { t } from "./lib/i18n";
import { routeTree } from "./routeTree.gen";
import { createQueryClient } from "./lib/query-client";

export function getRouter() {
  const queryClient = createQueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    scrollRestoration: true,
    // After a second. Until then the page they come from stays.
    defaultPendingComponent: PendingPage,
  });

  setupRouterSsrQueryIntegration({ router, queryClient });

  return router;
}

/** While the code of another page is on its way. */
function PendingPage() {
  return (
    <main className="flex min-h-dvh flex-col">
      <Loading isWholePage>{t("Loading…")}</Loading>
    </main>
  );
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
