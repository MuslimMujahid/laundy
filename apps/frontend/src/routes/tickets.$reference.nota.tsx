import { createFileRoute } from "@tanstack/react-router";

/** The nota of the open ticket. The page itself is in `tickets.tsx`. */
export const Route = createFileRoute("/tickets/$reference/nota")({
  // Browsers suggest the title as the name of the PDF.
  head: ({ params }) => ({
    meta: [{ title: `Nota ${params.reference} · Laundy` }],
  }),
});
