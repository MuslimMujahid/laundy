import { t } from "@/lib/i18n";
import type {
  AddStaffMemberVariables,
  ChangeAccessVariables,
  ResetSecondFactorVariables,
  StaffMember,
} from "@/lib/services/api/staff/staff.api";
import {
  useAddStaffMember,
  useChangeAccess,
  useResetSecondFactor,
} from "@/lib/services/api/staff/staff.queries";
import { useRepeatableSave, type SaveState } from "./use-repeatable-save";

/** Only an addition doesn't say who it is about, and only new access a revision. */
export type StaffRequest =
  AddStaffMemberVariables | ChangeAccessVariables | ResetSecondFactorVariables;

export type StaffSaveState = SaveState<StaffRequest, StaffMember>;

type OwnValues = "actionId" | "membershipId";

/** Changes the staff at most once per request, even when the reply is lost. */
export function useStaffSave(
  membershipId: string,
  onAdded: (member: StaffMember) => void,
) {
  const { mutateAsync: addStaffMember } = useAddStaffMember();
  const { mutateAsync: changeAccess } = useChangeAccess();
  const { mutateAsync: resetSecondFactor } = useResetSecondFactor();

  const { save, ...others } = useRepeatableSave(
    async (request: StaffRequest) => {
      if ("expectedRevision" in request) {
        return (await changeAccess(request)).data;
      }

      if ("staffId" in request) {
        return (await resetSecondFactor(request)).data;
      }

      const { data } = await addStaffMember(request);

      onAdded(data);

      return data;
    },
    {
      STAFF_CHANGED: t("Someone else changed this person first."),
      EMAIL_TAKEN: t(
        "Someone already signs in with this email address. Use another one.",
      ),
    },
  );

  const own = () => ({ actionId: crypto.randomUUID(), membershipId });

  return {
    ...others,
    add: (values: Omit<AddStaffMemberVariables, OwnValues>) =>
      save({ ...values, ...own() }),
    changeAccess: (values: Omit<ChangeAccessVariables, OwnValues>) =>
      save({ ...values, ...own() }),
    resetSecondFactor: (staffId: string) => save({ staffId, ...own() }),
  };
}
