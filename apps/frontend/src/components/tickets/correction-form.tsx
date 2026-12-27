import { useEffect, useState } from "react";
import { z } from "zod";
import {
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";
import type {
  CorrectTicketVariables,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import {
  formatRupiah,
  parseQuantity,
  previewAmount,
  toQuantityText,
} from "@/lib/utils/pricing";
import { previewDiscount, whyNoDiscount } from "@/lib/utils/promo";
import { instantToShopTime, shopTimeToInstant } from "@/lib/utils/shop-time";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { addPromiseIssue, addQuantityIssue } from "./intake-schema";
import { TextField } from "@/components/forms/text-field";
import { QuantityField } from "./order-fields";
import { describeAdjustment, listAdjustments } from "./priced-order";
import { PromiseField } from "./promise-field";
import { ReasonField, reasonSchema } from "./reason-field";

export type CorrectionValues = Pick<
  CorrectTicketVariables,
  "reason" | "customerName" | "customerPhone" | "promisedAt" | "lines"
>;

type CorrectionInput = {
  reason: string;
  customerName: string;
  customerPhone: string;
  /** Such as "2026-12-27T17:00", on the shop's clock. */
  promisedAt: string;
  /** What the owner typed for each line. */
  quantities: Record<string, string>;
};

function toInput(ticket: Ticket): CorrectionInput {
  return {
    reason: "",
    customerName: ticket.customerName,
    customerPhone: ticket.customerPhone ?? "",
    promisedAt: instantToShopTime(ticket.promisedAt, ticket.timeZone),
    quantities: Object.fromEntries(
      ticket.lines.map(({ id, quantity, unit }) => [
        id,
        toQuantityText(quantity, unit),
      ]),
    ),
  };
}

function createCorrectionSchema(ticket: Ticket) {
  const { promisedAt: earlierPromise } = toInput(ticket);

  return z
    .object({
      reason: reasonSchema(textKey("Enter why this is being corrected")),
      customerName: z
        .string()
        .trim()
        .min(1, textKey("Enter the customer's name")),
      customerPhone: z.string().trim(),
      promisedAt: z.string(),
      quantities: z.record(z.string(), z.string()),
    })
    .superRefine(({ customerPhone, promisedAt, quantities }, context) => {
      if (ticket.delivery && !customerPhone) {
        context.addIssue({
          code: "custom",
          path: ["customerPhone"],
          message: textKey("Enter a phone number for the delivery"),
        });
      }

      // The promise of a late ticket has passed, and may stay as it is.
      if (promisedAt !== earlierPromise) {
        addPromiseIssue(context, promisedAt, ticket.timeZone);
      }

      for (const { id, unit } of ticket.lines) {
        addQuantityIssue(context, id, quantities[id], unit);
      }
    });
}

/** The values to send. A promise left alone keeps its exact time. */
function toValues(
  { reason, customerName, customerPhone, ...input }: CorrectionInput,
  ticket: Ticket,
): CorrectionValues {
  const { promisedAt, timeZone, lines } = ticket;

  const instant =
    input.promisedAt === toInput(ticket).promisedAt
      ? null
      : shopTimeToInstant(input.promisedAt, timeZone);

  return {
    reason,
    customerName: customerName.trim(),
    customerPhone: customerPhone.trim() || undefined,
    promisedAt: instant?.toISOString() ?? promisedAt,
    lines: lines.map(({ id, unit, quantity }) => ({
      lineId: id,
      quantity: parseQuantity(input.quantities[id] ?? "", unit) ?? quantity,
    })),
  };
}

function isUnchanged(values: CorrectionValues, ticket: Ticket): boolean {
  return (
    values.customerName === ticket.customerName &&
    (values.customerPhone ?? null) === ticket.customerPhone &&
    values.promisedAt === ticket.promisedAt &&
    values.lines.every(
      ({ quantity }, index) => quantity === ticket.lines[index]?.quantity,
    )
  );
}

/** What the order costs then. Null while a quantity can't be read. */
function toCosts(
  { lines, discount, fee }: Ticket,
  quantities: CorrectionInput["quantities"],
) {
  const priced = lines.flatMap(({ id, serviceId, unit, unitPriceIdr }) => {
    const quantity = parseQuantity(quantities[id] ?? "", unit);

    return quantity === null
      ? []
      : [
          {
            serviceId,
            amountIdr: previewAmount(quantity, {
              unit,
              amountIdr: unitPriceIdr,
            }),
          },
        ];
  });

  if (priced.length < lines.length) {
    return null;
  }

  const discountIdr = discount ? previewDiscount(discount.promo, priced) : 0;

  return {
    discountIdr,
    /** Why the promo from intake takes nothing off, if there is one. */
    whyNoDiscount: discount && whyNoDiscount(discount.promo, priced),
    totalIdr:
      priced.reduce((sum, { amountIdr }) => sum + amountIdr, 0) -
      discountIdr +
      (fee?.amountIdr ?? 0),
  };
}

type CorrectionFormProps = FormFrameProps & {
  /** The ticket as it was when the form was opened. */
  ticket: Ticket;
  /** Whether the customer's name and number must stay as they are. */
  isCustomerFixed: boolean;
  onSubmit: (values: CorrectionValues) => Promise<void>;
};

export function CorrectionForm({
  ticket,
  isCustomerFixed,
  onSubmit,
  ...frame
}: CorrectionFormProps) {
  const [hasSentNothing, setHasSentNothing] = useState(false);
  const schema = createCorrectionSchema(ticket);

  const form = useAppForm({
    defaultValues: toInput(ticket),
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const values = toValues(schema.parse(value), ticket);

      if (isUnchanged(values, ticket)) {
        setHasSentNothing(true);
      } else {
        await onSubmit(values);
      }
    },
  });

  // The number may be what proves who the customer is, so an edit made before
  // the hold is dropped.
  const { customerName, customerPhone } = toInput(ticket);

  useEffect(() => {
    if (isCustomerFixed) {
      form.setFieldValue("customerName", customerName);
      form.setFieldValue("customerPhone", customerPhone);
    }
  }, [form, isCustomerFixed, customerName, customerPhone]);

  const customerHint = isCustomerFixed
    ? t("Can't be changed until the hold for the lost ticket is settled.")
    : undefined;

  return (
    <FormFrame
      title={t("Correct this ticket")}
      submitLabel={t("Save the correction")}
      cancelLabel={t("Go back")}
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <FieldGroup>
        <form.Field name="reason">
          {(field) => (
            <ReasonField
              id="correction-reason"
              label={t("Why is this being corrected?")}
              autoFocus
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
        <div className="flex flex-col gap-6 @lg/field-group:flex-row @lg/field-group:gap-5">
          <form.Field name="customerName">
            {(field) => (
              <TextField
                id="correction-name"
                label={t("Customer name")}
                hint={customerHint}
                readOnly={isCustomerFixed}
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
          <form.Field name="customerPhone">
            {(field) => (
              <TextField
                id="correction-phone"
                label={
                  ticket.delivery
                    ? t("Phone number")
                    : t("Phone number (optional)")
                }
                type="tel"
                hint={customerHint}
                readOnly={isCustomerFixed}
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
        </div>
        <form.Field name="promisedAt">
          {(field) => (
            <PromiseField
              id="correction-promise"
              timeZone={ticket.timeZone}
              current={toInput(ticket).promisedAt}
              legendVariant="label"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
        <FieldSet className="gap-0">
          <FieldLegend variant="label" className="mb-1">
            {t("Services")}
          </FieldLegend>
          <p className="text-muted-foreground">
            {t(
              "At the rates from intake. To add or remove a service, cancel the order and take it in again.",
            )}
          </p>
          {ticket.lines.map(({ id, label, unit, unitPriceIdr }) => (
            <form.Field key={id} name={`quantities.${id}`}>
              {(field) => (
                <QuantityField
                  id={`correction-${id}`}
                  label={label}
                  unit={unit}
                  rateIdr={unitPriceIdr}
                  value={field.state.value ?? ""}
                  errors={field.state.meta.errors}
                  onBlur={field.handleBlur}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
          ))}
        </FieldSet>
        <form.Subscribe selector={({ values }) => values}>
          {(values) => {
            const costs = toCosts(ticket, values.quantities);

            const isStillSame =
              hasSentNothing && isUnchanged(toValues(values, ticket), ticket);

            return (
              <>
                {ticket.discount && costs ? (
                  <p className="flex flex-wrap justify-between gap-x-4 border-t pt-5">
                    <span className="min-w-0 break-words">
                      {ticket.discount.promo.name}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {costs.whyNoDiscount
                        ? `${t("No discount")}. ${costs.whyNoDiscount}`
                        : formatRupiah(-costs.discountIdr)}
                    </span>
                  </p>
                ) : null}
                {listAdjustments({ ...ticket, discount: null }).map(
                  (adjustment) => (
                    <p
                      key={adjustment.kind}
                      className="flex flex-wrap justify-between gap-x-4 border-t pt-5"
                    >
                      <span className="min-w-0 break-words">
                        {describeAdjustment(adjustment)}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatRupiah(adjustment.amountIdr)}
                      </span>
                    </p>
                  ),
                )}
                <div className="flex flex-wrap items-center justify-between gap-x-4 border-t pt-5">
                  <span className="text-lg font-semibold">
                    {t("New total")}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-4">
                    {costs?.totalIdr === ticket.totalIdr ? null : (
                      <del className="text-lg text-muted-foreground tabular-nums">
                        <span className="sr-only">{t("Was")} </span>
                        {formatRupiah(ticket.totalIdr)}
                      </del>
                    )}
                    <output className="text-2xl font-bold tabular-nums">
                      {costs ? formatRupiah(costs.totalIdr) : "–"}
                    </output>
                  </span>
                </div>
                {isStillSame ? (
                  <FieldError>
                    {t("Nothing is different yet. Change at least one value.")}
                  </FieldError>
                ) : null}
              </>
            );
          }}
        </form.Subscribe>
      </FieldGroup>
    </FormFrame>
  );
}
