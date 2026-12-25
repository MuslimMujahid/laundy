import { useState } from "react";
import {
  getApiError,
  isOutcomeUnknown,
  toApiError,
} from "@/lib/services/api/api";
import type { SetPricesVariables } from "@/lib/services/api/shop/shop.api";
import { useSetPrices } from "@/lib/services/api/shop/shop.queries";

export type PriceSaveState =
  | { step: "idle" }
  | { step: "saving" }
  /** `request` can be sent again: with the same ID it counts only once. */
  | { step: "unknown"; request: SetPricesVariables; isChecking: boolean }
  | { step: "refused"; message: string }
  /** `isReplaced` when other prices came after these before the reply did. */
  | { step: "saved"; isReplaced: boolean };

/** Saves new prices at most once per request, even when the reply is lost. */
export function usePriceSave(membershipId: string) {
  const { mutateAsync: setPrices } = useSetPrices();
  const [state, setState] = useState<PriceSaveState>({ step: "idle" });

  async function send(request: SetPricesVariables): Promise<void> {
    try {
      const { data } = await setPrices(request);

      setState({
        step: "saved",
        isReplaced: data.version !== request.expectedVersion + 1,
      });
    } catch (error) {
      if (isOutcomeUnknown(error)) {
        setState({ step: "unknown", request, isChecking: false });
      } else {
        const hasChanged = getApiError(error)?.code === "RATES_CHANGED";

        setState({
          step: "refused",
          message: hasChanged
            ? "Someone else changed the prices first."
            : toApiError(error, "Please try again").message,
        });
      }
    }
  }

  function save(
    values: Omit<SetPricesVariables, "actionId" | "membershipId">,
  ): Promise<void> {
    setState({ step: "saving" });

    return send({ ...values, actionId: crypto.randomUUID(), membershipId });
  }

  function checkAgain(): void {
    if (state.step === "unknown") {
      setState({ ...state, isChecking: true });
      void send(state.request);
    }
  }

  /** Forgets the last result once something is changed again. */
  function clear(): void {
    setState((current) =>
      current.step === "saved" || current.step === "refused"
        ? { step: "idle" }
        : current,
    );
  }

  return { state, save, checkAgain, clear };
}
