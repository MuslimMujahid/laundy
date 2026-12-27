import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import type { ListedTicket } from "@/lib/services/api/tickets/tickets.api";

/** Without the customer, who stays at the shop. */
export type OverviewTicket = Pick<
  ListedTicket,
  | "reference"
  | "promisedAt"
  | "timeZone"
  | "readyAt"
  | "deliverAt"
  | "status"
  | "isOnHold"
  | "isUnchecked"
  | "isLateForDelivery"
  | "unfinishedServices"
>;

export type OverviewList = {
  /** Can be more than there are in `tickets`. */
  total: number;
  tickets: OverviewTicket[];
};

/** Lists from the same moment. */
export type Overview = {
  takenAt: string;
  overdue: OverviewList;
  notDue: OverviewList;
  awaitingCollection: OverviewList;
  /** Ready to be brought to the customer, or on the way. */
  deliveries: OverviewList;
};

export async function getOverview(
  membershipId: string,
): Promise<ApiResponse<Overview>> {
  const response = await api.get<ApiResponse<Overview>>("/overview", {
    params: { membershipId },
  });

  return response.data;
}
