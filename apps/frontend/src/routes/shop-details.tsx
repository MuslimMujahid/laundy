import { createFileRoute, redirect } from "@tanstack/react-router";

/** From before the settings had a page, for bookmarks. */
export const Route = createFileRoute("/shop-details")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/shop", replace: true });
  },
});
