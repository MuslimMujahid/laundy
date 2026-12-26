import type {
  DailyPayments,
  MethodTotal,
  PaymentTotal,
} from "@/lib/services/api/payments/payments.api";
import { PAYMENT_METHODS } from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { METHOD_LABELS, UNKNOWN_METHOD } from "./payment-labels";

const NOTHING: PaymentTotal = { count: 0, amountIdr: 0 };

const countPayments = (count: number) =>
  count === 1 ? "1 payment" : `${count} payments`;

const nameMethod = ({ method }: MethodTotal) =>
  method === null ? UNKNOWN_METHOD : METHOD_LABELS[method];

/** Always the three methods, and what has none only if there is something. */
const toRows = (methods: MethodTotal[]): MethodTotal[] => [
  ...PAYMENT_METHODS.map(
    (method) =>
      methods.find((total) => total.method === method) ?? {
        method,
        ...NOTHING,
      },
  ),
  ...methods.filter(({ method }) => method === null),
];

type PaymentTotalsProps = Pick<DailyPayments, "total" | "methods" | "staff">;

/** The day's money, once by how it was paid and once by who recorded it. */
export function PaymentTotals({ total, methods, staff }: PaymentTotalsProps) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
      <section
        aria-labelledby="day-total"
        className="overflow-hidden rounded-lg bg-card"
      >
        <div className="surface-primary px-4 py-5 sm:px-6">
          <h2 id="day-total" className="text-lg font-semibold">
            {total.count === 0 ? "No payments" : countPayments(total.count)}
          </h2>
          <p className="text-3xl font-bold tabular-nums">
            {formatRupiah(total.amountIdr)}
          </p>
        </div>
        <ul aria-label="By method" className="divide-y px-4 sm:px-6">
          {toRows(methods).map((row) => (
            <li
              key={row.method}
              className="flex flex-wrap items-baseline justify-between gap-x-4 py-3"
            >
              <span className="text-lg font-semibold">{nameMethod(row)}</span>{" "}
              <Amount {...row} />
            </li>
          ))}
        </ul>
      </section>
      {staff.length > 0 ? (
        <section
          aria-labelledby="staff-totals"
          className="rounded-lg bg-card px-4 pt-5 pb-2 sm:px-6"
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
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Amount({ count, amountIdr }: PaymentTotal) {
  return (
    <span className="tabular-nums">
      <span className="text-muted-foreground">
        {count === 0 ? null : countPayments(count)}
      </span>{" "}
      <span className="ml-2 text-lg font-bold">{formatRupiah(amountIdr)}</span>
    </span>
  );
}
