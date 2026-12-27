import type { DailyPayments } from "@/lib/services/api/payments/payments.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { Amount, countPayments, MoneyCard, nameMethod } from "./money-card";
import { describeMethod } from "./payment-labels";

type PaymentTotalsProps = Pick<
  DailyPayments,
  "total" | "methods" | "staff" | "refundTotal" | "refundMethods"
>;

/** The day's money, once by how it was paid and once by who recorded it. */
export function PaymentTotals({
  total,
  methods,
  staff,
  refundTotal,
  refundMethods,
}: PaymentTotalsProps) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
      <MoneyCard
        title={total.count === 0 ? "No payments" : countPayments(total.count)}
        total={total}
        refundTotal={refundTotal}
        methods={methods}
        refundMethods={refundMethods}
      />
      {staff.length > 0 ? (
        <section
          aria-labelledby="staff-totals"
          className="soft-card px-4 pt-5 pb-2 sm:px-6"
        >
          <h2 id="staff-totals" className="text-lg font-semibold">
            By staff member
          </h2>
          <ul className="divide-y">
            {staff.map((person) => (
              <li
                key={person.membershipId}
                className="flex flex-col gap-1 py-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="min-w-0 text-lg font-semibold break-words">
                    {person.staffName}
                  </span>{" "}
                  <Amount {...person} />
                </div>{" "}
                <p className="flex flex-wrap gap-x-4 text-muted-foreground">
                  {person.methods.map((row) => (
                    <span key={row.method}>
                      {nameMethod(row)} {formatRupiah(row.amountIdr)}{" "}
                    </span>
                  ))}
                  {person.refundMethods.map((row) => (
                    <span key={`refund-${row.method}`}>
                      Gave back {formatRupiah(row.amountIdr)}
                      {describeMethod(row.method)}{" "}
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
