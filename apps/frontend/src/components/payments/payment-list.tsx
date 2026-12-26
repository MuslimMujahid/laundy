import { Link } from "@tanstack/react-router";
import { TriangleAlertIcon } from "lucide-react";
import type { DailyPayment } from "@/lib/services/api/payments/payments.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { formatShopClock } from "@/lib/utils/shop-time";
import { METHOD_LABELS, UNKNOWN_METHOD } from "./payment-labels";
import { PaymentPhoto } from "./payment-photo";

type PaymentListProps = {
  payments: DailyPayment[];
  timeZone: string;
  /** Tickets and photos can only be opened there. */
  isAtShop: boolean;
  membershipId: string;
};

/** Every payment of the day, newest first. */
export function PaymentList({ payments, ...context }: PaymentListProps) {
  return (
    <section aria-labelledby="payment-list" className="rounded-lg bg-card">
      <h2
        id="payment-list"
        className="border-b px-4 py-4 text-lg font-semibold sm:px-6"
      >
        Every payment
      </h2>
      <ul className="divide-y">
        {payments.map((payment) => (
          <PaymentRow key={payment.actionId} payment={payment} {...context} />
        ))}
      </ul>
    </section>
  );
}

type PaymentRowProps = Omit<PaymentListProps, "payments"> & {
  payment: DailyPayment;
};

function PaymentRow({
  payment: {
    actionId,
    reference,
    amountIdr,
    method,
    hasPhoto,
    missingPhotoReason,
    isFromCheck,
    staffName,
    recordedAt,
  },
  timeZone,
  isAtShop,
  membershipId,
}: PaymentRowProps) {
  const needsPhoto = method === "transfer" || method === "qris";

  return (
    <li className="flex justify-between gap-4 px-4 py-3 sm:px-6">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="break-words">
          <span className="tabular-nums">
            {formatShopClock(recordedAt, timeZone)}
          </span>{" "}
          {isAtShop ? (
            <Link
              to="/tickets/$reference"
              params={{ reference }}
              className="mx-2 rounded-sm font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {reference}
            </Link>
          ) : (
            <span className="mx-2 font-bold">{reference}</span>
          )}{" "}
          <span className="text-muted-foreground">{staffName}</span>{" "}
        </p>
        {needsPhoto && !hasPhoto ? (
          <p className="break-words">
            <span className="font-semibold text-destructive">
              <TriangleAlertIcon
                aria-hidden="true"
                className="mr-1 inline size-4 align-[-0.15em]"
              />
              No photo
            </span>
            {missingPhotoReason === null ? null : `: ${missingPhotoReason}`}
          </p>
        ) : null}
        {hasPhoto ? (
          isAtShop ? (
            <PaymentPhoto
              reference={reference}
              actionId={actionId}
              membershipId={membershipId}
            />
          ) : (
            <p className="text-muted-foreground">
              With a photo, which can only be opened at the shop
            </p>
          )
        ) : null}
        {isFromCheck ? (
          <p className="text-muted-foreground">
            Recorded while checking the order after a backup
          </p>
        ) : null}
      </div>
      <p className="shrink-0 text-right">
        <span className="font-bold tabular-nums">
          {formatRupiah(amountIdr)}
        </span>{" "}
        <span className="block text-muted-foreground">
          {method === null ? UNKNOWN_METHOD : METHOD_LABELS[method]}
        </span>
      </p>
    </li>
  );
}
