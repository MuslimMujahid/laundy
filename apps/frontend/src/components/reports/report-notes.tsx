import { TicketNumber } from "@/components/payments/ticket-number";
import type {
  ReportNote,
  ShopReport,
  StaffNotes,
} from "@/lib/services/api/reports/reports.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { formatShopTime } from "@/lib/utils/shop-time";
import { Listed, MoreDetails, ReportCard } from "./report-card";

function describeStaff({
  cancellations,
  refundedIdr,
  corrections,
  missingPhotos,
  discounts,
  discountIdr,
}: StaffNotes): string {
  return [
    cancellations > 0 &&
      `${cancellations} cancelled${
        refundedIdr > 0 ? ` (${formatRupiah(refundedIdr)} given back)` : ""
      }`,
    corrections > 0 && `${corrections} corrected`,
    missingPhotos > 0 &&
      `${missingPhotos} ${missingPhotos === 1 ? "payment" : "payments"} without a photo`,
    discounts > 0 &&
      `${discounts} with a discount (${formatRupiah(discountIdr)})`,
  ]
    .filter(Boolean)
    .join(", ");
}

function describeNote({ kind, amountIdr, beforeIdr }: ReportNote): string {
  const amount = amountIdr === null ? null : formatRupiah(amountIdr);

  switch (kind) {
    case "cancellation":
      return amount === null ? "Cancelled" : `Cancelled, ${amount} given back`;
    case "correction":
      return beforeIdr === null || beforeIdr === amountIdr
        ? "Corrected, same total"
        : `Corrected from ${formatRupiah(beforeIdr)} to ${amount}`;
    case "missing_photo":
      return `Paid ${amount} without a photo`;
    case "discount":
      return `Taken in with ${amount} off`;
  }
}

type ReportNotesProps = {
  notes: ShopReport["notes"];
  timeZone: string;
  isAtShop: boolean;
};

/** What staff may do without asking, so that the owner can ask about it. */
export function ReportNotes({
  notes: { count, staff, items },
  timeZone,
  isAtShop,
}: ReportNotesProps) {
  return (
    <ReportCard
      title="To look into"
      description="Cancelled and corrected orders, payments without a photo, and discounts."
    >
      {count === 0 ? (
        <p>Nothing on these days</p>
      ) : (
        <>
          <ul aria-label="By staff member" className="divide-y border-t">
            {staff.map((person) => (
              <li key={person.membershipId} className="py-2.5 break-words">
                <span className="font-semibold">{person.staffName}</span>{" "}
                <span className="block text-muted-foreground">
                  {describeStaff(person)}
                </span>
              </li>
            ))}
          </ul>
          <MoreDetails label="Show each of them">
            <Listed shown={items.length} total={count} order="newest" />
            <ul aria-label="Everything to look into" className="divide-y">
              {items.map((note) => (
                <li
                  key={`${note.kind} ${note.actionId}`}
                  className="py-2.5 break-words"
                >
                  <p>
                    <TicketNumber
                      reference={note.reference}
                      isLink={isAtShop}
                    />{" "}
                    <span className="font-semibold">{describeNote(note)}</span>
                  </p>{" "}
                  {note.reason ? (
                    <p className="mx-2">Reason: {note.reason}</p>
                  ) : null}{" "}
                  <p className="mx-2 text-sm text-muted-foreground">
                    {note.staffName}, {formatShopTime(note.notedAt, timeZone)}
                  </p>
                </li>
              ))}
            </ul>
            {isAtShop ? null : (
              <p className="py-2 text-sm text-muted-foreground">
                The reasons are only shown at the shop.
              </p>
            )}
          </MoreDetails>
        </>
      )}
    </ReportCard>
  );
}
