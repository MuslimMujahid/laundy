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
      title="Penjemputan"
      shopName={shopName}
      reference={reference}
      customerName={customerName}
      customerPhone={customerPhone}
      address={address}
      note={note}
      timeLabel="Dijemput"
      at={pickupAt}
      timeZone={timeZone}
    >
      Tempel di tas. Ditimbang di toko.
    </AddressSlip>
  );
}
