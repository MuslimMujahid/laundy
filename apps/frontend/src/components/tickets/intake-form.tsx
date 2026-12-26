import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { useNow } from "@/lib/hooks/use-now";
import type { CurrentRates } from "@/lib/services/api/shop/shop.api";
import type { CreateTicketVariables } from "@/lib/services/api/tickets/tickets.api";
import {
  formatRupiah,
  parseQuantity,
  previewAmount,
} from "@/lib/utils/pricing";
import { describeDayAndTime, shopTimeToInstant } from "@/lib/utils/shop-time";
import { createIntakeSchema, type IntakeInput } from "./intake-schema";
import { TextField } from "@/components/forms/text-field";
import { QuantityField } from "./order-fields";
import { OrderSummary } from "./order-summary";
import { PromiseField } from "./promise-field";

const GROUP_ERROR_ID = "quantities-error";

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
  const now = useNow().wall;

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
      className="grid flex-1 content-start items-start gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,27.5rem)] lg:gap-10 lg:p-0"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup className="gap-7 rounded-lg bg-card lg:p-10 lg:pt-9">
        <h1 className="text-2xl font-bold lg:text-3xl">New ticket</h1>
        <div className="flex flex-col gap-6 @lg/field-group:flex-row @lg/field-group:gap-5">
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
        </div>

        <FieldSet className="gap-0">
          <FieldLegend className="mb-0">Services</FieldLegend>
          <form.Field name="quantities">
            {(group) => {
              const { errors } = group.state.meta;

              return (
                <>
                  {rates.services.map(
                    ({ serviceId, label, unit, amountIdr }) => (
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
                            groupErrorId={
                              errors.length > 0 ? GROUP_ERROR_ID : undefined
                            }
                            onBlur={field.handleBlur}
                            onChange={field.handleChange}
                          />
                        )}
                      </form.Field>
                    ),
                  )}
                  <FieldError id={GROUP_ERROR_ID} errors={errors} />
                </>
              );
            }}
          </form.Field>
        </FieldSet>

        <form.Field name="promisedAt">
          {(field) => (
            <PromiseField
              id="promisedAt"
              timeZone={timeZone}
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
      </FieldGroup>

      <form.Subscribe
        selector={(state) => [state.values, state.isSubmitting] as const}
      >
        {([{ customerName, promisedAt, quantities }, isSubmitting]) => {
          const lines = toLines(quantities, rates);
          const totalIdr = lines.reduce((sum, line) => sum + line.amountIdr, 0);
          const promise = shopTimeToInstant(promisedAt, timeZone);

          return (
            <div className="flex flex-col gap-5">
              <OrderSummary
                customerName={customerName}
                promise={
                  promise &&
                  describeDayAndTime(promise.getTime(), timeZone, now)
                }
                lines={lines.map(({ service, ...line }) => ({
                  ...line,
                  id: service.serviceId,
                  label: service.label,
                  unit: service.unit,
                }))}
                totalIdr={totalIdr}
              />

              {status}

              <Button
                type="submit"
                size="lg"
                disabled={isSubmitting || blockedReason !== null}
                aria-describedby={
                  blockedReason === null ? undefined : "blocked-reason"
                }
              >
                {mustConfirmTotal
                  ? `Confirm ${formatRupiah(totalIdr)} and save`
                  : "Save ticket"}
              </Button>
              {blockedReason === null ? null : (
                <p
                  id="blocked-reason"
                  role="status"
                  className="text-muted-foreground"
                >
                  {blockedReason}
                </p>
              )}
            </div>
          );
        }}
      </form.Subscribe>
    </form>
  );
}
