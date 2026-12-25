import type {
  AddStaffMemberVariables,
  ChangeAccessVariables,
  StaffMember,
} from "@/lib/services/api/staff/staff.api";
import {
  useAddStaffMember,
  useChangeAccess,
} from "@/lib/services/api/staff/staff.queries";
import { useRepeatableSave, type SaveState } from "./use-repeatable-save";

/** Only a change of someone's access says who they are. */
export type StaffRequest = AddStaffMemberVariables | ChangeAccessVariables;

export type StaffSaveState = SaveState<StaffRequest, StaffMember>;

type OwnValues = "actionId" | "membershipId";

/** Changes the staff at most once per request, even when the reply is lost. */
export function useStaffSave(membershipId: string, onAdded: () => void) {
  const { mutateAsync: addStaffMember } = useAddStaffMember();
  const { mutateAsync: changeAccess } = useChangeAccess();

  const { save, ...others } = useRepeatableSave(
    async (request: StaffRequest) => {
      if ("staffId" in request) {
        return (await changeAccess(request)).data;
      }

      const { data } = await addStaffMember(request);

      onAdded();

      return data;
    },
    {
      STAFF_CHANGED: "Someone else changed their access first.",
      EMAIL_TAKEN:
        "Someone already signs in with this email address. Use another one.",
    },
  );

  const own = () => ({ actionId: crypto.randomUUID(), membershipId });

  return {
    ...others,
    add: (values: Omit<AddStaffMemberVariables, OwnValues>) =>
      save({ ...values, ...own() }),
    changeAccess: (values: Omit<ChangeAccessVariables, OwnValues>) =>
      save({ ...values, ...own() }),
  };
}
