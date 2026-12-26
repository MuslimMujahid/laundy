import type {
  RegisterComputerVariables,
  RemoveComputerVariables,
  ShopComputer,
} from "@/lib/services/api/computers/computers.api";
import {
  useRegisterComputer,
  useRemoveComputer,
} from "@/lib/services/api/computers/computers.queries";
import { useRepeatableSave, type SaveState } from "./use-repeatable-save";

export type ComputerRequest =
  RegisterComputerVariables | RemoveComputerVariables;

export type ComputerSaveState = SaveState<ComputerRequest, ShopComputer>;

/** Registers or removes a computer once, even when the reply is lost. */
export function useComputerSave(membershipId: string) {
  const { mutateAsync: registerComputer } = useRegisterComputer();
  const { mutateAsync: removeComputer } = useRemoveComputer();

  const { save, ...others } = useRepeatableSave(
    async (request: ComputerRequest) =>
      "computerId" in request
        ? (await removeComputer(request)).data
        : (await registerComputer(request)).data,
    {},
  );

  return {
    ...others,
    register: (name: string) =>
      save({ actionId: crypto.randomUUID(), membershipId, name }),
    remove: (computerId: string) => save({ computerId, membershipId }),
  };
}
