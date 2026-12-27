import { useMutation, useQueryClient } from "@tanstack/react-query";
import { shopSessionQueryOptions } from "@/lib/services/api/shop/shop.queries";
import { whatsappStatusQueryOptions } from "@/lib/services/api/whatsapp/whatsapp.queries";
import { setShopLanguage } from "./shop-language.api";

/** Fails at once while offline, instead of changing the language much later. */
export function useSetShopLanguage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: setShopLanguage,
    networkMode: "always",
    onSuccess: async (_, { membershipId, language }) => {
      const { queryKey } = shopSessionQueryOptions();

      // A request already on its way may carry the language from before.
      await queryClient.cancelQueries({ queryKey });

      queryClient.setQueryData(queryKey, (shown) =>
        shown?.data.membershipId === membershipId
          ? {
              ...shown,
              data: { ...shown.data, shop: { ...shown.data.shop, language } },
            }
          : shown,
      );

      // It has examples of what customers read.
      queryClient.removeQueries({
        queryKey: whatsappStatusQueryOptions({ isConnecting: false }).queryKey,
      });
    },
    // The change may have arrived, and only its reply got lost.
    onError: () =>
      void queryClient.invalidateQueries({
        queryKey: shopSessionQueryOptions().queryKey,
      }),
  });
}
