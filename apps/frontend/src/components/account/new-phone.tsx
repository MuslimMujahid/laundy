import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { singlePress } from "@/components/forms/single-press";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useRepeatableSave } from "@/lib/hooks/use-repeatable-save";
import { secondFactorQueryOptions } from "@/lib/services/api/second-factor/second-factor.queries";
import type { ResetSecondFactorVariables } from "@/lib/services/api/staff/staff.api";
import { useResetSecondFactor } from "@/lib/services/api/staff/staff.queries";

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
    { STAFF_CHANGED: "It is already off. Open this page again." },
  );

  const isSaving = state.step === "saving";

  return (
    <div
      ref={contentRef}
      role="group"
      aria-label="New phone"
      tabIndex={-1}
      className="flex flex-col items-start gap-4 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
      {...focusHandlers}
    >
      {isConfirming ? (
        <Alert>
          <AlertTitle>Set up another phone?</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>
              The codes of your old phone and your recovery codes stop working
              at once. You are signed out everywhere else. Have the new phone at
              hand, and stay on this page until it is set up. If you leave
              before that, you need a new password link to go on.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                autoFocus
                variant="outline"
                size="sm"
                onClick={() => setIsConfirming(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                focusableWhenDisabled
                disabled={isSaving || state.step === "unknown"}
                {...singlePress(
                  () =>
                    void save({
                      staffId: membershipId,
                      membershipId,
                      actionId: crypto.randomUUID(),
                    }),
                )}
              >
                {isSaving ? "Saving…" : "Yes, use another phone"}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            clear();
            setIsConfirming(true);
          }}
        >
          Set up another phone
        </Button>
      )}

      {state.step === "unknown" ? (
        <OutcomeUnknown
          title="Outcome unknown"
          isChecking={state.isChecking}
          onCheckAgain={checkAgain}
        >
          Your old phone may or may not still work. Checking again sends the
          same request once more. It can only count once.
        </OutcomeUnknown>
      ) : null}

      {state.step === "refused" ? (
        <Alert variant="destructive">
          <AlertTitle>Nothing was changed</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
