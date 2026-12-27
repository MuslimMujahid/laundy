import { t } from "@/lib/i18n";
import type { Pickup } from "@/lib/services/api/pickups/pickups.api";
import { AddressSlip } from "./address-slip";

type PickupSlipProps = { pickup: Pickup; shopName: string; timeZone: string };

/** Goes along with whoever fetches the laundry, and comes back on the bag. */
export function PickupSlip({
  pickup: { reference, customerName, customerPhone, address, note, pickupAt },
  shopName,
  timeZone,
}: PickupSlipProps) {
  return (
    <AddressSlip
      title={t("Pickup slip")}
      shopName={shopName}
      reference={reference}
      customerName={customerName}
      customerPhone={customerPhone}
      address={address}
      note={note}
      timeLabel={t("Pickup on")}
      at={pickupAt}
      timeZone={timeZone}
    >
      {t("Attach this to the bag. It is weighed at the shop.")}
    </AddressSlip>
  );
}
