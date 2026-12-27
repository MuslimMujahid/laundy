import { t } from "@/lib/i18n";
import type {
  DailyPayments,
  MethodTotal,
  PaymentTotal,
} from "@/lib/services/api/payments/payments.api";
import { PAYMENT_METHODS } from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { describeMethod, nameMethod } from "./payment-labels";

const NOTHING: PaymentTotal = { count: 0, amountIdr: 0 };

const countPayments = (count: number) =>
  count === 1 ? t("1 payment") : t("{count} payments", { count });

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
      <section
        aria-labelledby="day-total"
        className="overflow-hidden soft-card"
      >
        <div className="surface-primary px-4 py-5 sm:px-6">
          <h2 id="day-total" className="text-lg font-semibold">
            {total.count === 0 ? t("No payments") : countPayments(total.count)}
          </h2>
          <p className="text-3xl font-bold tabular-nums">
            {formatRupiah(total.amountIdr)}
          </p>
          <GivenBack
            received={total}
            refund={refundTotal}
            className="mt-1 text-on-primary-soft"
          />
        </div>
        <ul aria-label={t("By method")} className="divide-y px-4 sm:px-6">
          {toRows(methods).map((row) => (
            <li
              key={row.method}
              className="flex flex-wrap items-baseline justify-between gap-x-4 py-3"
            >
              <span className="text-lg font-semibold">
                {nameMethod(row.method)}
              </span>{" "}
              <Amount {...row} />
              <GivenBack
                received={row}
                refund={refundMethods.find(
                  ({ method }) => method === row.method,
                )}
                className="w-full text-right text-muted-foreground"
              />
            </li>
          ))}
        </ul>
      </section>
      {staff.length > 0 ? (
        <section
          aria-labelledby="staff-totals"
          className="soft-card px-4 pt-5 pb-2 sm:px-6"
        >
          <h2 id="staff-totals" className="text-lg font-semibold">
            {t("By staff member")}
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
                      {nameMethod(row.method)}{" "}
                      {formatRupiah(row.amountIdr)}{" "}
                    </span>
                  ))}
                  {person.refundMethods.map((row) => (
                    <span key={`refund-${row.method}`}>
                      {t("Gave back {amount}{how}", {
                        amount: formatRupiah(row.amountIdr),
                        how: describeMethod(row.method),
                      })}{" "}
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

type GivenBackProps = {
  received: PaymentTotal;
  refund: PaymentTotal | undefined;
  className: string;
};

/** What should be left of it, to compare with the drawer. */
function GivenBack({ received, refund, className }: GivenBackProps) {
  if (!refund || refund.count === 0) {
    return null;
  }

  const leftIdr = received.amountIdr - refund.amountIdr;

  return (
    <p className={className}>
      {leftIdr < 0
        ? t("{amount} given back, {excess} more than came in", {
            amount: formatRupiah(refund.amountIdr),
            excess: formatRupiah(-leftIdr),
          })
        : t("{amount} given back, {left} left", {
            amount: formatRupiah(refund.amountIdr),
            left: formatRupiah(leftIdr),
          })}{" "}
    </p>
  );
}

function Amount({ count, amountIdr }: PaymentTotal) {
  return (
    <span className="tabular-nums">
      <span className="text-muted-foreground">
        {count === 0 ? null : countPayments(count)}
      </span>{" "}
      <span className="ml-2 text-lg font-semibold">
        {formatRupiah(amountIdr)}
      </span>
    </span>
  );
}
