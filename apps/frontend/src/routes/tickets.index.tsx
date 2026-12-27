import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/lib/i18n";

/** No ticket is open. The page itself is in `tickets.tsx`. */
export const Route = createFileRoute("/tickets/")({
  head: () => ({ meta: [{ title: `${t("Tickets")} · Laundy` }] }),
});
