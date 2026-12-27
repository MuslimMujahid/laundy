import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/lib/i18n";

/** One ticket is open. The page itself is in `tickets.tsx`. */
export const Route = createFileRoute("/tickets/$reference")({
  head: () => ({ meta: [{ title: `${t("Ticket")} · Laundy` }] }),
});
