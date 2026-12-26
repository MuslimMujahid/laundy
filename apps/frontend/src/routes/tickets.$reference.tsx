import { createFileRoute } from "@tanstack/react-router";

/** One ticket is open. The page itself is in `tickets.tsx`. */
export const Route = createFileRoute("/tickets/$reference")({
  head: () => ({ meta: [{ title: "Ticket · Laundy" }] }),
});
