import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { ApiResponse } from "@/lib/services/api/api.types";
import {
  createPromo,
  endPromo,
  getPromos,
  type OwnedPromo,
} from "./promos.api";

const PROMOS = ["promos"] as const;

export const promosQueryOptions = (membershipId: string) =>
  queryOptions({
    queryKey: [...PROMOS, membershipId],
    queryFn: () => getPromos(membershipId),
  });

/** Fails at once while offline, so nothing changes after the owner left. */
function usePromoMutation<Variables>(
  mutationFn: (variables: Variables) => Promise<ApiResponse<OwnedPromo>>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    networkMode: "always",
    // The list shows what was saved before the page says that it was.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: PROMOS }),
  });
}

export const useCreatePromo = () => usePromoMutation(createPromo);

export const useEndPromo = () => usePromoMutation(endPromo);
