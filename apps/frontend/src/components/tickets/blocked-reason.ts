import { t } from "@/lib/i18n";

/** Why a change can't be sent now, or null. */
export function getBlockedReason(
  step: string,
  isOnline: boolean,
  /** What to do while the outcome of the last change isn't known. */
  unknownReason: string,
): string | null {
  if (step === "saving") {
    return t("Saving…");
  }

  if (step === "unknown") {
    return unknownReason;
  }

  return isOnline
    ? null
    : t("Disconnected. Nothing can be changed until the connection is back.");
}
