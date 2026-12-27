import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { readEvidence } from "@/components/payments/payment-evidence";
import { useAppForm } from "@/lib/hooks/forms";
import { useNow } from "@/lib/hooks/use-now";
import { t } from "@/lib/i18n";
import type { Customer } from "@/lib/services/api/customers/customers.api";
import type {
  CurrentRates,
  ShopSession,
} from "@/lib/services/api/shop/shop.api";
import type { CreateTicketVariables } from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { describeDayAndTime, shopTimeToInstant } from "@/lib/utils/shop-time";
import { toWhatsappNumber } from "@/lib/utils/whatsapp-number";
import { createIntakeSchema, type IntakeInput } from "./intake-schema";
import { CustomerField } from "./customer-field";
import { QuantityField } from "./order-fields";
import { OrderSummary } from "./order-summary";
import { NO_PAYMENT, PaymentTime } from "./payment-time";
import { listAdjustments, priceOrder } from "./priced-order";
import { PromiseField } from "./promise-field";
import { PromoField } from "./promo-field";
import { WhatsappField } from "./whatsapp-field";

const GROUP_ERROR_ID = "quantities-error";

type IntakeFormProps = {
  rates: CurrentRates;
  shop: Pick<
    ShopSession["shop"],
    "timeZone" | "sendsWhatsapp" | "operatingMode"
  >;
  membershipId: string;
  /** What happened to the last save. Shown beside the Save button. */
  status: ReactNode;
  /** Why saving isn't possible right now, or null when it is. */
  blockedReason: string | null;
  /** Staff must agree to a total that changed since they quoted it. */
  mustConfirmTotal: boolean;
  onSubmit: (
    variables: Omit<CreateTicketVariables, "actionId" | "membershipId">,
    /** Whether to print the papers once it is saved. */
    printsPapers: boolean,
  ) => Promise<void>;
};

const defaultValues: IntakeInput = {
  customerName: "",
  customerPhone: "",
  whatsappUpdates: false,
  promisedAt: "",
  quantities: {},
  promoId: "",
  payment: NO_PAYMENT,
};

/** Whoever presses this says that the money is there, so it has the amount. */
function toSaveLabel(
  total: string,
  { isPaid, mustConfirm }: { isPaid: boolean; mustConfirm: boolean },
): string {
  if (isPaid) {
    return t("{total} received, save and print", { total });
  }

  return mustConfirm
    ? t("Confirm {total}, save and print", { total })
    : t("Save and print");
}

export function IntakeForm({
  rates,
  shop,
  membershipId,
  status,
  blockedReason,
  mustConfirmTotal,
  onSubmit,
}: IntakeFormProps) {
  const { timeZone } = shop;
  // In any other shop, the designated phone records the payments.
  const takesPayments = shop.operatingMode === "web";

  const schema = createIntakeSchema({
    rates,
    timeZone,
    takesPayments,
  });

  const now = useNow().wall;
  // The number that came from a chosen customer, rather than from staff.
  const filledPhone = useRef("");

  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: schema },
    onSubmitMeta: { printsPapers: true },
    onSubmit: async ({ value, meta }) => {
      const {
        customerName,
        customerPhone,
        promisedAt,
        whatsappUpdates,
        payment,
        ...input
      } = schema.parse(value);

      const { lines, discount, totalIdr } = priceOrder(input, rates);

      const evidence =
        takesPayments && payment.when === "now"
          ? readEvidence(payment).evidence
          : null;

      const instant = shopTimeToInstant(promisedAt, timeZone);

      // The schema already refused a missing time. A disabled button doesn't
      // stop every way of submitting a form.
      if (!instant || blockedReason !== null) {
        return;
      }

      await onSubmit(
        {
          rateListVersion: rates.version,
          customerName,
          customerPhone: customerPhone || undefined,
          // The owner may have turned messages off while this was open.
          whatsappUpdates: whatsappUpdates && shop.sendsWhatsapp,
          promisedAt: instant.toISOString(),
          lines: lines.map(({ serviceId, quantity }) => ({
            serviceId,
            quantity,
          })),
          promoId: discount?.promo.id,
          payment: evidence ? { amountIdr: totalIdr, ...evidence } : undefined,
        },
        meta.printsPapers,
      );
    },
  });

  /**
   * Typing in a field clears that field's error, but not one that it puts right
   * elsewhere. Left in place, it would block every later save.
   */
  function clearError(name: "quantities" | "customerPhone" | "promoId") {
    // Not every shop has every field.
    if (form.getFieldMeta(name)) {
      form.setFieldMeta(name, (meta) => ({
        ...meta,
        errorMap: { ...meta.errorMap, onSubmit: undefined },
      }));
    }
  }

  const customerSearch = {
    membershipId,
    timeZone,
    now,
    onChoose: ({ name, phone, whatsappUpdates }: Customer) => {
      form.setFieldValue("customerName", name);

      // A number that staff typed is news about a customer who had none. One
      // that was filled in belongs to the customer who was chosen before.
      if (
        phone === null &&
        form.getFieldValue("customerPhone") !== filledPhone.current
      ) {
        return;
      }

      filledPhone.current = phone ?? "";
      form.setFieldValue("customerPhone", filledPhone.current);

      if (shop.sendsWhatsapp) {
        // An old number may be one that can't get messages.
        form.setFieldValue(
          "whatsappUpdates",
          whatsappUpdates && toWhatsappNumber(filledPhone.current) !== null,
        );
      }
    },
  };

  return (
    <form
      noValidate
      className="grid flex-1 content-start items-start gap-6 px-4 pt-9 pb-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,27.5rem)] lg:gap-10 lg:p-0"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup className="gap-7 lg:soft-card lg:p-10 lg:pt-9">
        <h1 className="text-2xl font-bold lg:text-3xl">{t("New ticket")}</h1>
        <FieldGroup>
          <div className="flex flex-col gap-6 @lg/field-group:flex-row @lg/field-group:gap-5">
            <form.Field name="customerName">
              {(field) => (
                <CustomerField
                  id="customerName"
                  label={t("Customer name")}
                  part="name"
                  value={field.state.value}
                  errors={field.state.meta.errors}
                  onBlur={field.handleBlur}
                  onChange={field.handleChange}
                  {...customerSearch}
                />
              )}
            </form.Field>

            <form.Field name="customerPhone">
              {(field) => (
                <CustomerField
                  id="customerPhone"
                  label={t("Phone number (optional)")}
                  part="phone"
                  value={field.state.value}
                  errors={field.state.meta.errors}
                  onBlur={field.handleBlur}
                  onChange={field.handleChange}
                  {...customerSearch}
                />
              )}
            </form.Field>
          </div>

          {shop.sendsWhatsapp ? (
            <form.Field
              name="whatsappUpdates"
              listeners={{ onChange: () => clearError("customerPhone") }}
            >
              {(field) => (
                <WhatsappField
                  id="whatsappUpdates"
                  isChecked={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
          ) : null}
        </FieldGroup>

        <FieldSet className="gap-0">
          <FieldLegend className="mb-0">{t("Services")}</FieldLegend>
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
                        listeners={{
                          onChange: () => {
                            clearError("quantities");
                            clearError("promoId");
                          },
                        }}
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

        {rates.promos.length > 0 ? (
          <form.Field name="promoId">
            {(field) => (
              <form.Subscribe selector={({ values }) => values}>
                {(values) => (
                  <PromoField
                    id="promo"
                    promos={rates.promos}
                    lines={priceOrder(values, rates).lines}
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onChange={field.handleChange}
                  />
                )}
              </form.Subscribe>
            )}
          </form.Field>
        ) : null}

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
        {([{ customerName, promisedAt, payment, ...input }, isSubmitting]) => {
          const { lines, discount, totalIdr } = priceOrder(input, rates);
          const isBlocked = isSubmitting || blockedReason !== null;

          const describedBy =
            blockedReason === null ? undefined : "blocked-reason";

          const promise = shopTimeToInstant(promisedAt, timeZone);

          return (
            <div className="flex flex-col gap-5">
              <OrderSummary
                customerName={customerName}
                promise={
                  promise &&
                  describeDayAndTime(promise.getTime(), timeZone, now)
                }
                lines={lines.map(({ serviceId, ...line }) => ({
                  ...line,
                  id: serviceId,
                }))}
                adjustments={listAdjustments({ discount })}
                totalIdr={totalIdr}
              />

              {takesPayments ? (
                <form.Field name="payment">
                  {(field) => (
                    <PaymentTime
                      value={field.state.value}
                      errors={field.state.meta.errors}
                      isLocked={isSubmitting}
                      onChange={field.handleChange}
                    />
                  )}
                </form.Field>
              ) : null}

              {status}

              <div className="flex flex-col items-center gap-2">
                <Button
                  type="submit"
                  size="lg"
                  // A large amount doesn't fit on one line of a phone.
                  className="h-auto min-h-14 w-full py-2 whitespace-normal"
                  disabled={isBlocked}
                  aria-describedby={describedBy}
                >
                  {toSaveLabel(formatRupiah(totalIdr), {
                    isPaid: takesPayments && payment.when === "now",
                    mustConfirm: mustConfirmTotal,
                  })}
                </Button>
                <Button
                  variant="link"
                  className="px-4"
                  disabled={isBlocked}
                  aria-describedby={describedBy}
                  onClick={() =>
                    void form.handleSubmit({ printsPapers: false })
                  }
                >
                  {t("Save without printing")}
                </Button>
              </div>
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
