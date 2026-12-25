import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
          {(field) => {
            const { errors } = field.state.meta;
            const hasError = errors.length > 0;

            return (
              <Field data-invalid={hasError}>
                <FieldLabel htmlFor="customerName">Customer name</FieldLabel>
                <Input
                  id="customerName"
                  autoComplete="off"
                  value={field.state.value}
                  aria-invalid={hasError}
                  aria-describedby={hasError ? "customerName-error" : undefined}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError id="customerName-error" errors={errors} />
              </Field>
            );
          }}
        </form.Field>

        <form.Field name="customerPhone">
          {(field) => (
            <Field>
              <FieldLabel htmlFor="customerPhone">
                Phone number (optional)
              </FieldLabel>
              <Input
                id="customerPhone"
                type="tel"
                autoComplete="off"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>

        <form.Field name="promisedAt">
          {(field) => {
            const { errors } = field.state.meta;
            const hasError = errors.length > 0;

            return (
              <Field data-invalid={hasError}>
                <FieldLabel htmlFor="promisedAt">Promised for</FieldLabel>
                <Input
                  id="promisedAt"
                  type="datetime-local"
                  value={field.state.value}
                  aria-invalid={hasError}
                  aria-describedby={
                    hasError
                      ? "promisedAt-hint promisedAt-error"
                      : "promisedAt-hint"
                  }
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldDescription id="promisedAt-hint">
                  Shop time ({timeZone})
                </FieldDescription>
                <FieldError id="promisedAt-error" errors={errors} />
              </Field>
            );
          }}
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
                {(field) => {
                  const inputId = `quantity-${serviceId}`;
                  const rateId = `${inputId}-rate`;
                  const errorId = `${inputId}-error`;
                  const { errors } = field.state.meta;
                  const hasError = errors.length > 0;

                  return (
                    <Field data-invalid={hasError}>
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex flex-col gap-1">
                          <FieldLabel htmlFor={inputId}>
                            {label} ({unit === "kg" ? "kg" : "pieces"})
                          </FieldLabel>
                          <FieldDescription id={rateId}>
                            {formatRupiah(amountIdr)}/{unit}
                          </FieldDescription>
                        </div>
                        <Input
                          id={inputId}
                          className="w-28 text-right"
                          inputMode={unit === "kg" ? "decimal" : "numeric"}
                          autoComplete="off"
                          value={field.state.value ?? ""}
                          aria-invalid={hasError}
                          aria-describedby={
                            hasError ? `${rateId} ${errorId}` : rateId
                          }
                          onBlur={field.handleBlur}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                        />
                      </div>
                      <FieldError id={errorId} errors={errors} />
                    </Field>
                  );
                }}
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
