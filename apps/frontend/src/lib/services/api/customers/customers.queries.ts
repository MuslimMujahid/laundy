import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { searchCustomers, type CustomerSearchVariables } from "./customers.api";

/** Dropped as soon as it isn't shown, so no customers stay in memory. */
export const customerSearchQueryOptions = (
  variables: CustomerSearchVariables,
) =>
  queryOptions({
    queryKey: ["customers", "search", variables],
    queryFn: () => searchCustomers(variables),
    gcTime: 0,
    // The list keeps still while the next letter is looked up.
    placeholderData: keepPreviousData,
    // Staff are typing the details meanwhile, and the next letter asks again.
    retry: false,
  });
