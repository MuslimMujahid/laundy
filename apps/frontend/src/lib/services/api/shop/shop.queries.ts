import { queryOptions } from "@tanstack/react-query";
import { getCurrentRates, getShopSession } from "./shop.api";

export const shopQueryKeys = {
  all: ["shop"] as const,
  session: () => [...shopQueryKeys.all, "session"] as const,
  rates: () => [...shopQueryKeys.all, "rates"] as const,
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
