import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ConfirmPanel } from "@/components/forms/confirm-panel";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useRepeatableSave } from "@/lib/hooks/use-repeatable-save";
import { t } from "@/lib/i18n";
import { secondFactorQueryOptions } from "@/lib/services/api/second-factor/second-factor.queries";
import type { ResetSecondFactorVariables } from "@/lib/services/api/staff/staff.api";
import { useResetSecondFactor } from "@/lib/services/api/staff/staff.queries";

/** Why nothing can be sent in some steps. */
const BLOCKED_REASONS: Partial<Record<string, () => string>> = {
  saving: () => t("Saving…"),
  unknown: () => t("Check first whether your old phone still works"),
};

type NewPhoneProps = {
  /** The owner who is signed in. */
  membershipId: string;
  /** The old phone doesn't count any more. */
  onEnded: () => void;
};

/** Lets owners end their own two-step sign-in, to set it up on another phone. */
export function NewPhone({ membershipId, onEnded }: NewPhoneProps) {
  const queryClient = useQueryClient();
  const contentRef = useRef<HTMLDivElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);
  const [isConfirming, setIsConfirming] = useState(false);
  const { mutateAsync: resetSecondFactor } = useResetSecondFactor();

  const { state, save, checkAgain, clear } = useRepeatableSave(
    async (request: ResetSecondFactorVariables) => {
      const { data } = await resetSecondFactor(request);

      onEnded();
      // The set-up then takes the place of this.
      await queryClient.invalidateQueries(secondFactorQueryOptions());

      return data;
    },
    { STAFF_CHANGED: t("It is already off. Open this page again.") },
  );

  return (
    <div
      ref={contentRef}
      role="group"
      aria-label={t("New phone")}
      tabIndex={-1}
      className="flex flex-col items-start gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      {...focusHandlers}
    >
      {isConfirming ? (
        <ConfirmPanel
          title={t("Set up another phone?")}
          confirmLabel={t("Yes, use another phone")}
          confirmVariant="default"
          blockedReason={BLOCKED_REASONS[state.step]?.() ?? null}
          onCancel={() => setIsConfirming(false)}
          onConfirm={() =>
            void save({
              staffId: membershipId,
              membershipId,
              actionId: crypto.randomUUID(),
            })
          }
        >
          {t(
            "The codes of your old phone and your recovery codes stop working at once. You are signed out everywhere else. Have the new phone at hand, and stay on this page until it is set up. If you leave before that, you need a new password link to go on.",
          )}
        </ConfirmPanel>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            clear();
            setIsConfirming(true);
          }}
        >
          {t("Set up another phone")}
        </Button>
      )}

      {state.step === "unknown" ? (
        <OutcomeUnknown
          title={t("Outcome unknown")}
          isChecking={state.isChecking}
          onCheckAgain={checkAgain}
        >
          {t(
            "Your old phone may or may not still work. Checking again sends the same request once more. It can only count once.",
          )}
        </OutcomeUnknown>
      ) : null}

      {state.step === "refused" ? (
        <Alert variant="destructive">
          <AlertTitle>{t("Nothing was changed")}</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
