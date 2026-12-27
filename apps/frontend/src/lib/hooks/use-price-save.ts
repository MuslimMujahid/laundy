import { t } from "@/lib/i18n";
import type {
  PriceList,
  SetPricesVariables,
} from "@/lib/services/api/shop/shop.api";
import { useSetPrices } from "@/lib/services/api/shop/shop.queries";
import { useRepeatableSave, type SaveState } from "./use-repeatable-save";

export type PriceSaveState = SaveState<SetPricesVariables, PriceList>;

/** Saves new prices at most once per request, even when the reply is lost. */
export function usePriceSave(membershipId: string) {
  const { mutateAsync: setPrices } = useSetPrices();

  const { save, ...others } = useRepeatableSave(
    async (request: SetPricesVariables) => (await setPrices(request)).data,
    { RATES_CHANGED: t("Someone else changed the prices first.") },
  );

  return {
    ...others,
    save: (values: Omit<SetPricesVariables, "actionId" | "membershipId">) =>
      save({ ...values, actionId: crypto.randomUUID(), membershipId }),
  };
}
