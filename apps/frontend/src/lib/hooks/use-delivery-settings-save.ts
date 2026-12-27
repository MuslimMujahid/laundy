import { t } from "@/lib/i18n";
import type {
  DeliverySettings,
  SaveDeliverySettingsVariables,
} from "@/lib/services/api/delivery/delivery.api";
import { useSaveDeliverySettings } from "@/lib/services/api/delivery/delivery.queries";
import { useRepeatableSave, type SaveState } from "./use-repeatable-save";

export type DeliverySaveState = SaveState<
  SaveDeliverySettingsVariables,
  DeliverySettings
>;

/** Saves the settings at most once per request, even when the reply is lost. */
export function useDeliverySettingsSave(membershipId: string) {
  const { mutateAsync } = useSaveDeliverySettings();

  const { save, ...others } = useRepeatableSave(
    async (request: SaveDeliverySettingsVariables) =>
      (await mutateAsync(request)).data,
    { DELIVERY_CHANGED: t("Someone else changed the settings first.") },
  );

  return {
    ...others,
    save: (
      values: Omit<SaveDeliverySettingsVariables, "actionId" | "membershipId">,
    ) => save({ ...values, actionId: crypto.randomUUID(), membershipId }),
  };
}
