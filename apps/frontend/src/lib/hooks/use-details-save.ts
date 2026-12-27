import { t } from "@/lib/i18n";
import type {
  SetShopDetailsVariables,
  ShopDetails,
} from "@/lib/services/api/shop-details/shop-details.api";
import { useSetShopDetails } from "@/lib/services/api/shop-details/shop-details.queries";
import { useRepeatableSave, type SaveState } from "./use-repeatable-save";

export type DetailsSaveState = SaveState<SetShopDetailsVariables, ShopDetails>;

/** Saves the texts at most once per request, even when the reply is lost. */
export function useDetailsSave(membershipId: string) {
  const { mutateAsync: setShopDetails } = useSetShopDetails();

  const { save, ...others } = useRepeatableSave(
    async (request: SetShopDetailsVariables) =>
      (await setShopDetails(request)).data,
    { DETAILS_CHANGED: t("Someone else changed them first.") },
  );

  return {
    ...others,
    save: (
      values: Omit<SetShopDetailsVariables, "actionId" | "membershipId">,
    ) => save({ ...values, actionId: crypto.randomUUID(), membershipId }),
  };
}
