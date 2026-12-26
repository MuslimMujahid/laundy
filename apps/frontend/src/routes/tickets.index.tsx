import { createFileRoute } from "@tanstack/react-router";

/** No ticket is open. The page itself is in `tickets.tsx`. */
export const Route = createFileRoute("/tickets/")({
  head: () => ({ meta: [{ title: "Tickets · Laundy" }] }),
});
