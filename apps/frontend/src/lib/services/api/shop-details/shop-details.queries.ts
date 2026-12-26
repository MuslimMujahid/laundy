import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { getApiError } from "@/lib/services/api/api";
import { getShopDetails, setShopDetails } from "./shop-details.api";

export const shopDetailsQueryOptions = () =>
  queryOptions({ queryKey: ["shop-details"], queryFn: getShopDetails });

/** Fails at once while offline, so nothing changes after the owner left. */
export function useSetShopDetails() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: setShopDetails,
    networkMode: "always",
    onSuccess: async (saved) => {
      const { queryKey } = shopDetailsQueryOptions();

      // A request already on its way may carry the texts from before.
      await queryClient.cancelQueries({ queryKey });

      queryClient.setQueryData(queryKey, (shown) =>
        shown && shown.data.version > saved.data.version ? shown : saved,
      );
    },
    onError: (error) => {
      if (getApiError(error)?.code === "DETAILS_CHANGED") {
        void queryClient.invalidateQueries(shopDetailsQueryOptions());
      }
    },
  });
}
