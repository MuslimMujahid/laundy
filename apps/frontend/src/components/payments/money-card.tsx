import { useId, type ReactNode } from "react";
import { t } from "@/lib/i18n";
import type {
  MethodTotal,
  PaymentTotal,
} from "@/lib/services/api/payments/payments.api";
import { PAYMENT_METHODS } from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { nameMethod } from "./payment-labels";

const NOTHING: PaymentTotal = { count: 0, amountIdr: 0 };

export const countPayments = (count: number) =>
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

type MoneyCardProps = {
  title: string;
  total: PaymentTotal;
  refundTotal: PaymentTotal;
  /** Only the methods that were used. */
  methods: MethodTotal[];
  refundMethods: MethodTotal[];
  /** Under the amount. */
  children?: ReactNode;
};

/** The money of a day or a longer period, and how it was paid. */
export function MoneyCard({
  title,
  total,
  refundTotal,
  methods,
  refundMethods,
  children,
}: MoneyCardProps) {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className="overflow-hidden soft-card">
      <div className="surface-primary px-4 py-5 sm:px-6">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-3xl font-bold tabular-nums">
          {formatRupiah(total.amountIdr)}
        </p>
        <GivenBack
          received={total}
          refund={refundTotal}
          className="mt-1 text-on-primary-soft"
        />
        {children}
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
              refund={refundMethods.find(({ method }) => method === row.method)}
              className="w-full text-right text-muted-foreground"
            />
          </li>
        ))}
      </ul>
    </section>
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

export function Amount({ count, amountIdr }: PaymentTotal) {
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
