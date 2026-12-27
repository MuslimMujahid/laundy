import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { t } from "@/lib/i18n";
import { toApiError } from "@/lib/services/api/api";
import type { PaymentPhotoVariables } from "@/lib/services/api/payments/payments.api";
import { paymentPhotoQueryOptions } from "@/lib/services/api/payments/payments.queries";
import { cn } from "@/lib/utils/cn";
import { toPhotoUrl } from "@/lib/utils/photo";

type PaymentPhotoProps = PaymentPhotoVariables & {
  /** Tells the buttons of several payments apart when they are read out. */
  reference: string;
};

/** The photo that shows a payment. Only loaded when someone asks for it. */
export function PaymentPhoto({
  reference,
  actionId,
  membershipId,
}: PaymentPhotoProps) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="link"
        size="inline"
        className="min-h-11 underline"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? t("Hide photo") : t("View photo")}{" "}
        <span className="sr-only">
          {t("of the payment for {reference}", { reference })}
        </span>
      </Button>
      <div id={panelId} hidden={!isOpen} className="w-full pb-2">
        {isOpen ? (
          <LoadedPhoto actionId={actionId} membershipId={membershipId} />
        ) : null}
      </div>
    </div>
  );
}

function LoadedPhoto(variables: PaymentPhotoVariables) {
  const { data, error, isFetching, refetch } = useQuery(
    paymentPhotoQueryOptions(variables),
  );

  const isOnline = useIsOnline();

  if (data) {
    return <PhotoImage jpeg={data.data.jpeg} />;
  }

  if (error || !isOnline) {
    return (
      <div role="alert" className="flex flex-col items-start gap-1">
        <p className="font-semibold text-destructive">
          {error
            ? toApiError(error, t("The photo couldn't be loaded")).message
            : t("Disconnected. The photo loads once the connection is back.")}
        </p>
        <Button
          variant="link"
          size="inline"
          className="min-h-11 underline"
          focusableWhenDisabled
          disabled={isFetching || !isOnline}
          onClick={() => void refetch()}
        >
          {isFetching ? t("Trying…") : t("Try again")}
        </Button>
      </div>
    );
  }

  return <p aria-busy="true">{t("Loading the photo…")}</p>;
}

type PhotoImageProps = { jpeg: string; className?: string };

export function PhotoImage({ jpeg, className }: PhotoImageProps) {
  return (
    <img
      src={toPhotoUrl(jpeg)}
      alt={t("What the customer showed as proof of the payment")}
      className={cn(
        "max-h-[70dvh] max-w-full rounded-lg border object-contain",
        className,
      )}
    />
  );
}
