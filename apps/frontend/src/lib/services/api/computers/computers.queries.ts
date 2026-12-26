import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { isOutcomeUnknown } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import { shopQueryKeys } from "@/lib/services/api/shop/shop.queries";
import {
  getComputers,
  registerComputer,
  removeComputer,
  type ShopComputer,
} from "./computers.api";

export const computersQueryOptions = () =>
  queryOptions({ queryKey: ["computers"], queryFn: getComputers });

/** Fails at once while offline, so nothing changes after the owner left. */
function useComputerMutation<Variables>(
  mutationFn: (variables: Variables) => Promise<ApiResponse<ShopComputer>>,
) {
  const queryClient = useQueryClient();
  const { queryKey } = computersQueryOptions();

  return useMutation({
    mutationFn,
    networkMode: "always",
    onSuccess: async ({ data: saved }) => {
      // A request already on its way may carry the list from before.
      await queryClient.cancelQueries({ queryKey });

      queryClient.setQueryData(queryKey, (shown) =>
        shown
          ? {
              ...shown,
              data: shown.data.some(({ id }) => id === saved.id)
                ? shown.data.map((computer) =>
                    computer.id === saved.id ? saved : computer,
                  )
                : [saved, ...shown.data],
            }
          : shown,
      );

      void queryClient.invalidateQueries({ queryKey });

      // Whoever removes the computer they sit at loses access themselves.
      if (saved.isCurrent) {
        void queryClient.invalidateQueries({
          queryKey: shopQueryKeys.session(),
        });
      }
    },
    onError: (error) => {
      if (!isOutcomeUnknown(error)) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export const useRegisterComputer = () => useComputerMutation(registerComputer);

export const useRemoveComputer = () => useComputerMutation(removeComputer);
