import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { TicketChangeState } from "@/lib/hooks/use-ticket-change";
import { OutcomeUnknown } from "./outcome-unknown";

type ChangeOutcomeProps = {
  state: TicketChangeState<unknown>;
  /** What staff must not do until the outcome is known. */
  unknown: { title: string; advice: ReactNode };
  onCheckAgain: () => void;
};

/** What became of the last change, unless it went through. */
export function ChangeOutcome({
  state,
  unknown,
  onCheckAgain,
}: ChangeOutcomeProps) {
  if (state.step === "unknown") {
    return (
      <OutcomeUnknown
        title={unknown.title}
        isChecking={state.isChecking}
        onCheckAgain={onCheckAgain}
      >
        {unknown.advice}
      </OutcomeUnknown>
    );
  }

  if (state.step !== "stopped") {
    return null;
  }

  return (
    <Alert variant="destructive">
      <AlertTitle>The change was not saved</AlertTitle>
      <AlertDescription>
        {state.notice.kind === "refused"
          ? state.notice.message
          : "Try again. If the first attempt still arrives, it won't count twice."}
      </AlertDescription>
    </Alert>
  );
}
