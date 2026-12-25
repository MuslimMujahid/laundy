import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { toApiError } from "@/lib/services/api/api";

type LoadFailureProps = {
  title: string;
  error: Error | null;
  isRetrying: boolean;
  onRetry: () => void;
};

/** Says that nothing could be loaded. Stays while a retry is running. */
export function LoadFailure({
  title,
  error,
  isRetrying,
  onRetry,
}: LoadFailureProps) {
  const isOnline = useIsOnline();

  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>
          {isOnline
            ? toApiError(error, "Trying to reach the server").message
            : "Disconnected. This loads once the connection is back."}
        </p>
        <Button
          variant="outline"
          size="sm"
          focusableWhenDisabled
          disabled={isRetrying}
          onClick={onRetry}
        >
          {isRetrying ? "Trying…" : "Try again"}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
