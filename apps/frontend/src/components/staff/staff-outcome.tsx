import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { StaffSaveState } from "@/lib/hooks/use-staff-save";
import { ROLE_LABELS } from "./staff-roles";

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
          title="Outcome unknown"
          isChecking={state.isChecking}
          onCheckAgain={onCheckAgain}
        >
          This change may or may not have been saved. Checking again sends the
          same change once more. It can only count once.
        </OutcomeUnknown>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>The change was not saved</AlertTitle>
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
        <AlertTitle>The two-step sign-in of {name} is off</AlertTitle>
        <AlertDescription>
          They were signed out everywhere. To set it up again, they need a new
          password link.
        </AlertDescription>
      </Alert>
    );
  }

  const isAddition = !("staffId" in request);
  const revisionAfter = isAddition ? 1 : request.expectedRevision + 1;

  if (revision !== revisionAfter) {
    return (
      <Alert role="status">
        <AlertTitle>Saved, but changed again since</AlertTitle>
        <AlertDescription>
          Another owner changed the access of {name} after you did. This page
          shows what counts now.
        </AlertDescription>
      </Alert>
    );
  }

  if (isAddition) {
    return (
      <Alert role="status" variant="success">
        <AlertTitle>{name} was added</AlertTitle>
        <AlertDescription>
          They can&apos;t sign in yet. Make a password link for them and pass it
          on.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert role="status" variant="success">
      <AlertTitle>
        {active ? `The access of ${name} was saved` : `${name} was deactivated`}
      </AlertTitle>
      <AlertDescription>
        {active
          ? `From now on: ${roles.map((role) => ROLE_LABELS[role]).join(", ")}.`
          : "They were signed out everywhere and can't open the shop any more."}
      </AlertDescription>
    </Alert>
  );
}
