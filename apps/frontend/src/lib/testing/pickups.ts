import type { Pickup } from "@/lib/services/api/pickups/pickups.api";

/** A request that a colleague saved for 17:00 at the shop on 25 December. */
export function pickupOf(changes: Partial<Pickup> = {}): Pickup {
  const terms = {
    customerName: "Ibu Sari",
    customerPhone: "0812 3333 4444",
    address: "Jl. Kenanga 12",
    note: "Green gate",
    pickupAt: "2026-12-25T10:00:00.000Z",
  };

  return {
    id: "pickup-1",
    reference: "J-0001",
    state: "requested",
    revision: 1,
    endedAt: null,
    ticketReference: null,
    changes: [
      {
        actionId: "requested",
        kind: "requested",
        terms,
        reason: null,
        staffName: "Budi",
        changedAt: "2026-12-25T02:00:00.000Z",
      },
    ],
    ...terms,
    ...changes,
  };
}
