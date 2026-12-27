import { t } from "@/lib/i18n";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { AddressSlip } from "./address-slip";

type CourierSlipProps = {
  ticket: Pick<
    Ticket,
    | "reference"
    | "customerName"
    | "customerPhone"
    | "timeZone"
    | "delivery"
    | "payment"
  >;
  shopName: string;
};

/**
 * Goes along with whoever brings the laundry. Nobody has to ask for money at
 * the door.
 */
export function CourierSlip({ ticket, shopName }: CourierSlipProps) {
  const { reference, customerName, customerPhone, timeZone, delivery } = ticket;

  // Staff may have changed it to collection just before printing.
  return delivery ? (
    <AddressSlip
      title={t("Delivery slip")}
      shopName={shopName}
      reference={reference}
      customerName={customerName}
      customerPhone={customerPhone}
      address={delivery.address}
      note={delivery.note}
      timeLabel={t("Delivery")}
      at={delivery.deliverAt}
      timeZone={timeZone}
    >
      {ticket.payment
        ? t("Already paid at the shop. Don't ask for money.")
        : null}
    </AddressSlip>
  ) : null;
}
