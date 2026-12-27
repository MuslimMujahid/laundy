import { useState } from "react";
import { t } from "@/lib/i18n";
import {
  getApiError,
  isOutcomeUnknown,
  toApiError,
} from "@/lib/services/api/api";

export type SaveState<Request, Result> =
  | { step: "idle" }
  | { step: "saving"; request: Request }
  /** `request` can be sent again: with the same ID it counts only once. */
  | { step: "unknown"; request: Request; isChecking: boolean }
  | { step: "refused"; request: Request; message: string }
  | { step: "saved"; request: Request; result: Result };

/**
 * Saves something at most once per request, even when the reply is lost. The
 * request must carry an action ID.
 */
export function useRepeatableSave<Request, Result>(
  send: (request: Request) => Promise<Result>,
  /** What to say about an error code, instead of the backend's message. */
  refusals: Partial<Record<string, string>>,
) {
  const [state, setState] = useState<SaveState<Request, Result>>({
    step: "idle",
  });

  async function attempt(request: Request): Promise<void> {
    try {
      setState({ step: "saved", request, result: await send(request) });
    } catch (error) {
      if (isOutcomeUnknown(error)) {
        setState({ step: "unknown", request, isChecking: false });
      } else {
        const message =
          refusals[getApiError(error)?.code ?? ""] ??
          toApiError(error, t("Please try again")).message;

        setState({ step: "refused", request, message });
      }
    }
  }

  function save(request: Request): Promise<void> {
    setState({ step: "saving", request });

    return attempt(request);
  }

  function checkAgain(): void {
    if (state.step === "unknown") {
      setState({ ...state, isChecking: true });
      void attempt(state.request);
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
