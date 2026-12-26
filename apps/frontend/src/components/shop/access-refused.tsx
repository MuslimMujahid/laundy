import { TwoStep } from "@/components/account/two-step";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
            <AlertTitle>A password isn&apos;t enough here</AlertTitle>
            <AlertDescription>
              This isn&apos;t a registered computer of the shop. Here, an owner
              also needs a code from their phone.
            </AlertDescription>
          </Alert>
          <TwoStep session={null} />
        </>
      );
    case "COMPUTER_NOT_REGISTERED":
      return (
        <Alert>
          <AlertTitle>This isn&apos;t a computer of the shop</AlertTitle>
          <AlertDescription>
            You can only work on a computer that the owner has registered. If
            this one is in the shop, ask the owner to register it, and then sign
            in again.
          </AlertDescription>
        </Alert>
      );
    default:
      return (
        <Alert>
          <AlertTitle>No shop access</AlertTitle>
          <AlertDescription>
            This account doesn&apos;t belong to a shop, or not any more. Ask the
            owner for access.
          </AlertDescription>
        </Alert>
      );
  }
}
