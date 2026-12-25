import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import type { CurrentRates } from "@/lib/services/api/shop/shop.api";
import type { CreateTicketVariables } from "@/lib/services/api/tickets/tickets.api";
import {
  formatRupiah,
  parseQuantity,
  previewAmount,
} from "@/lib/utils/pricing";
import { shopTimeToInstant } from "@/lib/utils/shop-time";
import { createIntakeSchema, type IntakeInput } from "./intake-schema";
import { TextField } from "@/components/forms/text-field";
import { QuantityField } from "./order-fields";

type IntakeFormProps = {
  rates: CurrentRates;
  timeZone: string;
  /** What happened to the last save. Shown beside the Save button. */
  status: ReactNode;
  /** Why saving isn't possible right now, or null when it is. */
  blockedReason: string | null;
  /** Staff must agree to a total that changed since they quoted it. */
  mustConfirmTotal: boolean;
  onSubmit: (
    variables: Omit<CreateTicketVariables, "actionId" | "membershipId">,
  ) => Promise<void>;
};

const defaultValues: IntakeInput = {
  customerName: "",
  customerPhone: "",
  promisedAt: "",
  quantities: {},
};

function toLines(
  quantities: IntakeInput["quantities"],
  { services }: CurrentRates,
) {
  return services.flatMap((service) => {
    const quantity = parseQuantity(
      quantities[service.serviceId] ?? "",
      service.unit,
    );

    return quantity === null
      ? []
      : [{ service, quantity, amountIdr: previewAmount(quantity, service) }];
  });
}

export function IntakeForm({
  rates,
  timeZone,
  status,
  blockedReason,
  mustConfirmTotal,
  onSubmit,
}: IntakeFormProps) {
  const schema = createIntakeSchema(rates.services, timeZone);

  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const { customerName, customerPhone, promisedAt, quantities } =
        schema.parse(value);

      const instant = shopTimeToInstant(promisedAt, timeZone);

      // The schema already refused a missing time. A disabled button doesn't
      // stop every way of submitting a form.
      if (!instant || blockedReason !== null) {
        return;
      }

      await onSubmit({
        rateListVersion: rates.version,
        customerName,
        customerPhone: customerPhone || undefined,
        promisedAt: instant.toISOString(),
        lines: toLines(quantities, rates).map(({ service, quantity }) => ({
          serviceId: service.serviceId,
          quantity,
        })),
      });
    },
  });

  // Typing in a field clears that field's error, but this one belongs to the
  // whole group. Left in place, it would block every later save.
  function clearMissingQuantityError() {
    form.setFieldMeta("quantities", (meta) => ({
      ...meta,
      errorMap: { ...meta.errorMap, onSubmit: undefined },
    }));
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field name="customerName">
          {(field) => (
            <TextField
              id="customerName"
              label="Customer name"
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
              id="customerPhone"
              label="Phone number (optional)"
              type="tel"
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
              id="promisedAt"
              label="Promised for"
              type="datetime-local"
              hint={`Shop time (${timeZone})`}
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>

        <FieldSet>
          <FieldLegend>Services</FieldLegend>
          <FieldGroup className="gap-4">
            {rates.services.map(({ serviceId, label, unit, amountIdr }) => (
              <form.Field
                key={serviceId}
                name={`quantities.${serviceId}`}
                listeners={{ onChange: clearMissingQuantityError }}
              >
                {(field) => (
                  <QuantityField
                    id={`quantity-${serviceId}`}
                    label={label}
                    unit={unit}
                    rateIdr={amountIdr}
                    value={field.state.value ?? ""}
                    errors={field.state.meta.errors}
                    onBlur={field.handleBlur}
                    onChange={field.handleChange}
                  />
                )}
              </form.Field>
            ))}
          </FieldGroup>
          <form.Field name="quantities">
            {(field) => <FieldError errors={field.state.meta.errors} />}
          </form.Field>
        </FieldSet>

        <form.Subscribe
          selector={(state) =>
            [state.values.quantities, state.isSubmitting] as const
          }
        >
          {([quantities, isSubmitting]) => {
            const total = formatRupiah(
              toLines(quantities, rates).reduce(
                (sum, { amountIdr }) => sum + amountIdr,
                0,
              ),
            );

            return (
              <>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-medium">Total</span>
                  <output className="text-2xl font-semibold tabular-nums">
                    {total}
                  </output>
                </div>

                {status}

                <div className="flex flex-col gap-2">
                  <Button
                    type="submit"
                    size="lg"
                    disabled={isSubmitting || blockedReason !== null}
                    aria-describedby={
                      blockedReason === null ? undefined : "blocked-reason"
                    }
                  >
                    {mustConfirmTotal
                      ? `Confirm ${total} and save`
                      : "Save ticket"}
                  </Button>
                  {blockedReason === null ? null : (
                    <p
                      id="blocked-reason"
                      role="status"
                      className="text-sm text-muted-foreground"
                    >
                      {blockedReason}
                    </p>
                  )}
                </div>
              </>
            );
          }}
        </form.Subscribe>
      </FieldGroup>
    </form>
  );
}
