import {
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { getApiError } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import { shopSessionQueryOptions } from "@/lib/services/api/shop/shop.queries";
import {
  cancelPickup,
  changePickup,
  getPickup,
  getPickups,
  receivePickup,
  requestPickup,
  type Pickup,
} from "./pickups.api";

export const pickupQueryKeys = {
  all: ["pickups"] as const,
  list: (membershipId: string) =>
    [...pickupQueryKeys.all, "list", membershipId] as const,
  one: (pickupId: string, membershipId: string) =>
    [...pickupQueryKeys.all, "one", membershipId, pickupId] as const,
};

/** The open requests by agreed time, and those that ended today. */
export const pickupsQueryOptions = (membershipId: string) =>
  queryOptions({
    queryKey: pickupQueryKeys.list(membershipId),
    queryFn: () => getPickups(membershipId),
    // A colleague can bring a bag in while the list stays open.
    refetchInterval: 60_000,
  });

export const pickupQueryOptions = (pickupId: string, membershipId: string) =>
  queryOptions({
    queryKey: pickupQueryKeys.one(pickupId, membershipId),
    queryFn: () => getPickup(pickupId, membershipId),
  });

/** Loads what is on the page again, and whether the menu still needs it. */
export async function refreshPickups(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: pickupQueryKeys.all }),
    queryClient.invalidateQueries(shopSessionQueryOptions()),
  ]);
}

/** Shows the answer at once, in its place in the list. */
async function showChangedPickup(
  queryClient: QueryClient,
  membershipId: string,
  { data: changed }: ApiResponse<Pickup>,
): Promise<void> {
  const { queryKey } = pickupsQueryOptions(membershipId);

  // A request already on its way may carry the list from before the change.
  await queryClient.cancelQueries({ queryKey });

  queryClient.setQueryData(queryKey, (shown) => {
    if (!shown) {
      return shown;
    }

    const others = shown.data.filter(({ id }) => id !== changed.id);
    const old = shown.data.find(({ id }) => id === changed.id);
    // Replies can arrive in the wrong order.
    const latest = old && old.revision > changed.revision ? old : changed;

    return {
      ...shown,
      data: [...others, latest].sort(
        (a, b) => Date.parse(a.pickupAt) - Date.parse(b.pickupAt),
      ),
    };
  });

  void refreshPickups(queryClient);
}

/**
 * Fails at once while offline, instead of changing something much later. The
 * same request can be sent again, because it counts only once.
 */
function usePickupMutation<Variables extends { membershipId: string }>(
  mutationFn: (variables: Variables) => Promise<ApiResponse<Pickup>>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    networkMode: "always",
    onSuccess: (saved, { membershipId }) =>
      showChangedPickup(queryClient, membershipId, saved),
    onError: (error) => {
      const code = getApiError(error)?.code;

      if (code === "PICKUP_CHANGED" || code === "DELIVERY_CHANGED") {
        void refreshPickups(queryClient);
      }
    },
  });
}

export const useRequestPickup = () => usePickupMutation(requestPickup);
export const useChangePickup = () => usePickupMutation(changePickup);
export const useReceivePickup = () => usePickupMutation(receivePickup);
export const useCancelPickup = () => usePickupMutation(cancelPickup);
