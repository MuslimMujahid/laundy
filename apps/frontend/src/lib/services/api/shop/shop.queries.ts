import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { getApiError } from "@/lib/services/api/api";
import {
  getCurrentRates,
  getPriceList,
  getShopSession,
  reportActivity,
  setLanguage,
  setPrices,
} from "./shop.api";

export const shopQueryKeys = {
  all: ["shop"] as const,
  session: () => [...shopQueryKeys.all, "session"] as const,
  rates: () => [...shopQueryKeys.all, "rates"] as const,
  prices: () => [...shopQueryKeys.all, "prices"] as const,
};

/** Refetched when the tab regains focus, which notices a sign-out elsewhere. */
export const shopSessionQueryOptions = () =>
  queryOptions({ queryKey: shopQueryKeys.session(), queryFn: getShopSession });

/**
 * Never refreshed in the background: the total must not change after staff
 * have quoted it. The backend refuses a save that uses old rates.
 */
export const currentRatesQueryOptions = () =>
  queryOptions({
    queryKey: shopQueryKeys.rates(),
    queryFn: getCurrentRates,
    staleTime: Infinity,
    gcTime: 0,
  });

export const priceListQueryOptions = () =>
  queryOptions({ queryKey: shopQueryKeys.prices(), queryFn: getPriceList });

/** A lost report is no problem. The next one counts just as much. */
export const useReportActivity = () =>
  useMutation({ mutationFn: reportActivity, networkMode: "always" });

/** Fails at once while offline, instead of changing the language much later. */
export function useSetLanguage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: setLanguage,
    networkMode: "always",
    onSuccess: async (_, { membershipId, language }) => {
      const { queryKey } = shopSessionQueryOptions();

      // A request already on its way may carry the language from before.
      await queryClient.cancelQueries({ queryKey });

      queryClient.setQueryData(queryKey, (shown) =>
        shown?.data.membershipId === membershipId
          ? { ...shown, data: { ...shown.data, language } }
          : shown,
      );
    },
  });
}

/** Fails at once while offline, so a price can't change after the owner left. */
export function useSetPrices() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: setPrices,
    networkMode: "always",
    onSuccess: async (saved) => {
      const { queryKey } = priceListQueryOptions();

      // A request already on its way may carry the prices from before.
      await queryClient.cancelQueries({ queryKey });

      queryClient.setQueryData(queryKey, (shown) =>
        shown && shown.data.version > saved.data.version ? shown : saved,
      );
    },
    onError: (error) => {
      if (getApiError(error)?.code === "RATES_CHANGED") {
        void queryClient.invalidateQueries(priceListQueryOptions());
      }
    },
  });
}
