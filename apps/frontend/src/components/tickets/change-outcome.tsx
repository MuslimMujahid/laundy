import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { TicketChangeState } from "@/lib/hooks/use-ticket-change";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { t } from "@/lib/i18n";

type ChangeOutcomeProps = {
  state: TicketChangeState<unknown>;
  /** What staff must not do until the outcome is known. */
  unknown: { title: string; advice: ReactNode };
  onCheckAgain: () => void;
  /** Whether the same change can still be made. */
  canTryAgain?: boolean;
};

/** What became of the last change, unless it went through. */
export function ChangeOutcome({
  state,
  unknown,
  onCheckAgain,
  canTryAgain = true,
}: ChangeOutcomeProps) {
  if (state.step === "unknown") {
    return (
      <OutcomeUnknown
        title={unknown.title}
        isChecking={state.isChecking}
        onCheckAgain={onCheckAgain}
        className="rounded-none"
      >
        {unknown.advice}
      </OutcomeUnknown>
    );
  }

  if (state.step !== "stopped") {
    return null;
  }

  const advice = canTryAgain
    ? t("Try again. If the first attempt still arrives, it won't count twice.")
    : null;

  return (
    <Alert variant="destructive" className="rounded-none">
      <AlertTitle>{t("The change was not saved")}</AlertTitle>
      <AlertDescription>
        {state.notice.kind === "refused" ? state.notice.message : advice}
      </AlertDescription>
    </Alert>
  );
}
