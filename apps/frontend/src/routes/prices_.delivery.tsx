import { createFileRoute, redirect } from "@tanstack/react-router";

/** From before the settings had a page, for bookmarks. */
export const Route = createFileRoute("/prices_/delivery")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/delivery", replace: true });
  },
});
