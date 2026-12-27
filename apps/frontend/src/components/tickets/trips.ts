import type {
  DeliveryTrip,
  Ticket,
  TripOutcome,
} from "@/lib/services/api/tickets/tickets.api";

type Trips = Pick<Ticket, "trips">;

/** The trip that is on its way. */
export const findOpenTrip = ({ trips }: Trips): DeliveryTrip | null =>
  trips.find(({ outcome }) => outcome === null) ?? null;

/** How the order got to the customer. Null if they collected it. */
export function findDelivered({ trips }: Trips): TripOutcome | null {
  const trip = trips.find(({ outcome }) => outcome?.result === "delivered");

  return trip?.outcome ?? null;
}
