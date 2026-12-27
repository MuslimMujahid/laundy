import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

type OutcomeUnknownProps = {
  title: string;
  /** What staff must not do until this has been checked. */
  children: ReactNode;
  isChecking: boolean;
  onCheckAgain: () => void;
  className?: string;
};

/** Shown while nobody can tell whether the server recorded something. */
export function OutcomeUnknown({
  title,
  children,
  isChecking,
  onCheckAgain,
  className,
}: OutcomeUnknownProps) {
  return (
    <Alert variant="destructive" className={className}>
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>{children}</p>
        <Button
          variant="outline"
          // Keeps keyboard focus here if the check fails.
          focusableWhenDisabled
          disabled={isChecking}
          onClick={onCheckAgain}
        >
          {isChecking ? t("Checking…") : t("Check again")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
