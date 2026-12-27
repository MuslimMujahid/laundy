import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { getApiError } from "@/lib/services/api/api";
import { shopSessionQueryOptions } from "@/lib/services/api/shop/shop.queries";
import {
  getCouriers,
  getDeliverySettings,
  saveDeliverySettings,
} from "./delivery.api";

export const deliverySettingsQueryOptions = (membershipId: string) =>
  queryOptions({
    queryKey: ["delivery-settings", membershipId],
    queryFn: () => getDeliverySettings(membershipId),
  });

export const couriersQueryOptions = (membershipId: string) =>
  queryOptions({
    queryKey: ["couriers", membershipId],
    queryFn: () => getCouriers(membershipId),
  });

/** Fails at once while offline, so nothing changes after the owner left. */
export function useSaveDeliverySettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: saveDeliverySettings,
    networkMode: "always",
    onSuccess: async (saved, { membershipId }) => {
      const { queryKey } = deliverySettingsQueryOptions(membershipId);

      // A request already on its way may carry the settings from before.
      await queryClient.cancelQueries({ queryKey });

      queryClient.setQueryData(queryKey, (shown) =>
        shown && shown.data.version > saved.data.version ? shown : saved,
      );

      // It says whether the shop delivers.
      void queryClient.invalidateQueries(shopSessionQueryOptions());
    },
    onError: (error, { membershipId }) => {
      if (getApiError(error)?.code === "DELIVERY_CHANGED") {
        void queryClient.invalidateQueries(
          deliverySettingsQueryOptions(membershipId),
        );
      }
    },
  });
}
