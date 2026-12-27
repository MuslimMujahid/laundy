import { t } from "@/lib/i18n";
import type {
  CancelPickupVariables,
  ChangePickupVariables,
  Pickup,
  ReceivePickupVariables,
  RequestPickupVariables,
} from "@/lib/services/api/pickups/pickups.api";
import {
  useCancelPickup,
  useChangePickup,
  useReceivePickup,
  useRequestPickup,
} from "@/lib/services/api/pickups/pickups.queries";
import { useRepeatableSave, type SaveState } from "./use-repeatable-save";

export type PickupRequest =
  | { kind: "request"; variables: RequestPickupVariables }
  | { kind: "change"; variables: ChangePickupVariables }
  | { kind: "receive"; variables: ReceivePickupVariables }
  | { kind: "cancel"; variables: CancelPickupVariables };

export type PickupSaveState = SaveState<PickupRequest, Pickup>;

/** Without who does it, and what it is based on. */
type Values<Variables> = Omit<
  Variables,
  "actionId" | "membershipId" | "pickupId" | "expectedRevision"
>;

export type PickupValues = Values<RequestPickupVariables>;

/** Saves what happens to a request once, even when the reply is lost. */
export function usePickupSave(membershipId: string) {
  const { mutateAsync: request } = useRequestPickup();
  const { mutateAsync: change } = useChangePickup();
  const { mutateAsync: receive } = useReceivePickup();
  const { mutateAsync: cancel } = useCancelPickup();

  function send(sent: PickupRequest) {
    switch (sent.kind) {
      case "request":
        return request(sent.variables);
      case "change":
        return change(sent.variables);
      case "receive":
        return receive(sent.variables);
      case "cancel":
        return cancel(sent.variables);
    }
  }

  const { save, ...others } = useRepeatableSave(
    async (sent: PickupRequest) => (await send(sent)).data,
    {
      PICKUP_CHANGED: t(
        "Someone else changed this request first. Look at it again.",
      ),
      DELIVERY_CHANGED: t("The shop doesn't offer home pickup any more."),
    },
  );

  const newAction = () => ({ actionId: crypto.randomUUID(), membershipId });

  const onto = ({ id, revision }: Pickup) => ({
    ...newAction(),
    pickupId: id,
    expectedRevision: revision,
  });

  return {
    ...others,
    request: (values: PickupValues) =>
      save({ kind: "request", variables: { ...newAction(), ...values } }),
    change: (pickup: Pickup, values: PickupValues) =>
      save({ kind: "change", variables: { ...onto(pickup), ...values } }),
    receive: (pickup: Pickup) =>
      save({ kind: "receive", variables: onto(pickup) }),
    cancel: (pickup: Pickup, values: Values<CancelPickupVariables>) =>
      save({ kind: "cancel", variables: { ...onto(pickup), ...values } }),
  };
}
