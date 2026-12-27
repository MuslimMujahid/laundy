import type {
  CreatePromoVariables,
  EndPromoVariables,
  OwnedPromo,
} from "@/lib/services/api/promos/promos.api";
import {
  useCreatePromo,
  useEndPromo,
} from "@/lib/services/api/promos/promos.queries";
import { useRepeatableSave, type SaveState } from "./use-repeatable-save";

export type PromoRequest = CreatePromoVariables | EndPromoVariables;

export type PromoSaveState = SaveState<PromoRequest, OwnedPromo>;

/** Creates or ends a promo once, even when the reply is lost. */
export function usePromoSave(membershipId: string) {
  const { mutateAsync: createPromo } = useCreatePromo();
  const { mutateAsync: endPromo } = useEndPromo();

  const { save, ...others } = useRepeatableSave(
    async (request: PromoRequest) =>
      "promoId" in request
        ? (await endPromo(request)).data
        : (await createPromo(request)).data,
    {},
  );

  return {
    ...others,
    create: (values: Omit<CreatePromoVariables, "actionId" | "membershipId">) =>
      save({ ...values, actionId: crypto.randomUUID(), membershipId }),
    end: (promoId: string) => save({ promoId, membershipId }),
  };
}
