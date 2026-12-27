import { TicketNumber } from "@/components/payments/ticket-number";
import { t } from "@/lib/i18n";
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
  deliveries,
}: StaffNotes): string {
  return [
    cancellations > 0 &&
      (refundedIdr > 0
        ? t("{count} cancelled ({amount} given back)", {
            count: cancellations,
            amount: formatRupiah(refundedIdr),
          })
        : t("{count} cancelled", { count: cancellations })),
    corrections > 0 && t("{count} corrected", { count: corrections }),
    missingPhotos > 0 &&
      (missingPhotos === 1
        ? t("1 payment without a photo")
        : t("{count} payments without a photo", { count: missingPhotos })),
    discounts > 0 &&
      t("{count} with a discount ({amount})", {
        count: discounts,
        amount: formatRupiah(discountIdr),
      }),
    deliveries > 0 && t("{count} with another delivery", { count: deliveries }),
  ]
    .filter(Boolean)
    .join(", ");
}

function describeNote({ kind, amountIdr, beforeIdr }: ReportNote): string {
  const amount = formatRupiah(amountIdr ?? 0);

  switch (kind) {
    case "cancellation":
      return amountIdr === null
        ? t("Cancelled")
        : t("Cancelled, {amount} given back", { amount });
    case "correction":
      return beforeIdr === null || beforeIdr === amountIdr
        ? t("Corrected, same total")
        : t("Corrected from {before} to {after}", {
            before: formatRupiah(beforeIdr),
            after: amount,
          });
    case "missing_photo":
      return t("Paid {amount} without a photo", { amount });
    case "discount":
      return t("Taken in with {amount} off", { amount });
    case "delivery":
      return t("Delivery changed, total from {before} to {after}", {
        before: formatRupiah(beforeIdr ?? 0),
        after: amount,
      });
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
      title={t("To look into")}
      description={t(
        "Cancelled and corrected orders, payments without a photo, discounts, and deliveries that changed a total.",
      )}
    >
      {count === 0 ? (
        <p>{t("Nothing on these days")}</p>
      ) : (
        <>
          <ul aria-label={t("By staff member")} className="divide-y border-t">
            {staff.map((person) => (
              <li key={person.membershipId} className="py-2.5 break-words">
                <span className="font-semibold">{person.staffName}</span>{" "}
                <span className="block text-muted-foreground">
                  {describeStaff(person)}
                </span>
              </li>
            ))}
          </ul>
          <MoreDetails label={t("Show each of them")}>
            <Listed shown={items.length} total={count} order="newest" />
            <ul aria-label={t("Everything to look into")} className="divide-y">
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
                    <p className="mx-2">
                      {t("Reason: {reason}", { reason: note.reason })}
                    </p>
                  ) : null}{" "}
                  <p className="mx-2 text-sm text-muted-foreground">
                    {note.staffName}, {formatShopTime(note.notedAt, timeZone)}
                  </p>
                </li>
              ))}
            </ul>
            {isAtShop ? null : (
              <p className="py-2 text-sm text-muted-foreground">
                {t("The reasons are only shown at the shop.")}
              </p>
            )}
          </MoreDetails>
        </>
      )}
    </ReportCard>
  );
}
