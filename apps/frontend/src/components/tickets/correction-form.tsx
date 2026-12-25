import { useEffect, useState } from "react";
import { z } from "zod";
import {
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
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
import { instantToShopTime, shopTimeToInstant } from "@/lib/utils/shop-time";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { addPromiseIssue, addQuantityIssue } from "./intake-schema";
import { TextField } from "@/components/forms/text-field";
import { QuantityField } from "./order-fields";
import { ReasonField, reasonSchema } from "./reason-field";

export type CorrectionValues = Pick<
  CorrectTicketVariables,
  "reason" | "customerName" | "customerPhone" | "promisedAt" | "lines"
>;

type CorrectionInput = {
  reason: string;
  customerName: string;
  customerPhone: string;
  /** The value of a `datetime-local` input, on the shop's clock. */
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
      reason: reasonSchema("Enter why this is being corrected"),
      customerName: z.string().trim().min(1, "Enter the customer's name"),
      customerPhone: z.string().trim(),
      promisedAt: z.string(),
      quantities: z.record(z.string(), z.string()),
    })
    .superRefine(({ promisedAt, quantities }, context) => {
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

/** Null while a quantity can't be read. */
function toTotal(
  { lines }: Ticket,
  quantities: CorrectionInput["quantities"],
): number | null {
  const amounts = lines.map(({ id, unit, unitPriceIdr }) => {
    const quantity = parseQuantity(quantities[id] ?? "", unit);

    return (
      quantity && previewAmount(quantity, { unit, amountIdr: unitPriceIdr })
    );
  });

  return amounts.reduce<number | null>(
    (sum, amount) => (sum === null || amount === null ? null : sum + amount),
    0,
  );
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
    ? "Can't be changed until the hold for the lost ticket is settled."
    : undefined;

  return (
    <FormFrame
      label="Correct this ticket"
      submitLabel="Save the correction"
      cancelLabel="Go back"
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <FieldGroup>
        <form.Field name="reason">
          {(field) => (
            <ReasonField
              id="correction-reason"
              label="Why is this being corrected?"
              autoFocus
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
        <form.Field name="customerName">
          {(field) => (
            <TextField
              id="correction-name"
              label="Customer name"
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
              label="Phone number (optional)"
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
        <form.Field name="promisedAt">
          {(field) => (
            <TextField
              id="correction-promise"
              label="Promised for"
              type="datetime-local"
              hint={`Shop time (${ticket.timeZone})`}
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
        <FieldSet>
          <FieldLegend>Services</FieldLegend>
          <p className="text-sm text-muted-foreground">
            At the rates from intake. To add or remove a service, cancel the
            order and take it in again.
          </p>
          <FieldGroup className="gap-4">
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
          </FieldGroup>
        </FieldSet>
        <form.Subscribe selector={({ values }) => values}>
          {(values) => {
            const total = toTotal(ticket, values.quantities);

            const isStillSame =
              hasSentNothing && isUnchanged(toValues(values, ticket), ticket);

            return (
              <>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-medium">New total</span>
                  <output className="text-2xl font-semibold tabular-nums">
                    {total === null ? "–" : formatRupiah(total)}
                  </output>
                </div>
                {isStillSame ? (
                  <FieldError>
                    Nothing is different yet. Change at least one value.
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
