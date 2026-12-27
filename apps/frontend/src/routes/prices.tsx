import { createFileRoute, redirect } from "@tanstack/react-router";

/** From before the settings had a page, for bookmarks. */
export const Route = createFileRoute("/prices")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/prices", replace: true });
  },
});
