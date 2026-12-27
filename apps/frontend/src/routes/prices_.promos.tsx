import { createFileRoute, redirect } from "@tanstack/react-router";

/** From before the settings had a page, for bookmarks. */
export const Route = createFileRoute("/prices_/promos")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/promos", replace: true });
  },
});
