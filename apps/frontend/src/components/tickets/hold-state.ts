import type { Ticket } from "@/lib/services/api/tickets/tickets.api";

/** Changes whenever a hold is opened or settled. */
export const toHoldState = ({ holds }: Pick<Ticket, "holds">): string =>
  holds
    .map(({ actionId, resolution }) => `${actionId}:${resolution?.actionId}`)
    .join();
