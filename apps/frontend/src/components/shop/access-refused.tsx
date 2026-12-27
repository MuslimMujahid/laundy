import { TwoStep } from "@/components/account/two-step";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";
import { getApiError } from "@/lib/services/api/api";

type AccessRefusedProps = {
  error: Error | null;
};

/** Says why someone who is signed in can't open the shop, and what to do. */
export function AccessRefused({ error }: AccessRefusedProps) {
  switch (getApiError(error)?.code) {
    case "SECOND_FACTOR_REQUIRED":
      return (
        <>
          <Alert>
            <AlertTitle>{t("A password isn't enough here")}</AlertTitle>
            <AlertDescription>
              {t(
                "This isn't a registered computer of the shop. Here, an owner also needs a code from their phone.",
              )}
            </AlertDescription>
          </Alert>
          <TwoStep session={null} />
        </>
      );
    case "COMPUTER_NOT_REGISTERED":
      return (
        <Alert>
          <AlertTitle>{t("This isn't a computer of the shop")}</AlertTitle>
          <AlertDescription>
            {t(
              "You can only work on a computer that the owner has registered. If this one is in the shop, ask the owner to register it, and then sign in again.",
            )}
          </AlertDescription>
        </Alert>
      );
    default:
      return (
        <Alert>
          <AlertTitle>{t("No shop access")}</AlertTitle>
          <AlertDescription>
            {t(
              "This account doesn't belong to a shop, or not any more. Ask the owner for access.",
            )}
          </AlertDescription>
        </Alert>
      );
  }
}
