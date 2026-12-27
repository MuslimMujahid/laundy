import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { StaffSaveState } from "@/lib/hooks/use-staff-save";
import { ROLE_LABELS } from "./staff-roles";
import { t } from "@/lib/i18n";

type StaffOutcomeProps = {
  state: StaffSaveState;
  onCheckAgain: () => void;
};

/** What became of the last change to the staff. */
export function StaffOutcome({ state, onCheckAgain }: StaffOutcomeProps) {
  switch (state.step) {
    case "unknown":
      return (
        <OutcomeUnknown
          title={t("Outcome unknown")}
          isChecking={state.isChecking}
          onCheckAgain={onCheckAgain}
        >
          {t(
            "This change may or may not have been saved. Checking again sends the same change once more. It can only count once.",
          )}
        </OutcomeUnknown>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("The change was not saved")}</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      );
    case "saved":
      return <SavedNotice {...state} />;
    default:
      return null;
  }
}

function SavedNotice({
  request,
  result: { name, active, roles, revision },
}: Extract<StaffSaveState, { step: "saved" }>) {
  if ("staffId" in request && !("expectedRevision" in request)) {
    return (
      <Alert role="status" variant="success">
        <AlertTitle>
          {t("The two-step sign-in of {name} is off", { name })}
        </AlertTitle>
        <AlertDescription>
          {t(
            "They were signed out everywhere. To set it up again, they need a new password link.",
          )}
        </AlertDescription>
      </Alert>
    );
  }

  const isAddition = !("staffId" in request);
  const revisionAfter = isAddition ? 1 : request.expectedRevision + 1;

  if (revision !== revisionAfter) {
    return (
      <Alert role="status">
        <AlertTitle>{t("Saved, but changed again since")}</AlertTitle>
        <AlertDescription>
          {t(
            "Another owner changed the access of {name} after you did. This page shows what counts now.",
            { name },
          )}
        </AlertDescription>
      </Alert>
    );
  }

  if (isAddition) {
    return (
      <Alert role="status" variant="success">
        <AlertTitle>{t("{name} was added", { name })}</AlertTitle>
        <AlertDescription>
          {t(
            "They can't sign in yet. Make a password link for them and pass it on.",
          )}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert role="status" variant="success">
      <AlertTitle>
        {active
          ? t("The access of {name} was saved", { name })
          : t("{name} was deactivated", { name })}
      </AlertTitle>
      <AlertDescription>
        {active
          ? t("From now on: {roles}.", {
              roles: roles.map((role) => ROLE_LABELS[role]()).join(", "),
            })
          : t(
              "They were signed out everywhere and can't open the shop any more.",
            )}
      </AlertDescription>
    </Alert>
  );
}
