import { createFileRoute, redirect } from "@tanstack/react-router";

/** From before the settings had a page, for bookmarks. */
export const Route = createFileRoute("/whatsapp")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/whatsapp", replace: true });
  },
});
