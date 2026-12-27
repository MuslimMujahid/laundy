import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { Loading } from "@/components/brand/loading";
import { Choice } from "@/components/forms/choice";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { TextField } from "@/components/forms/text-field";
import { LoadFailure } from "@/components/shop/load-failure";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import { currentRatesQueryOptions } from "@/lib/services/api/shop/shop.queries";
import type {
  ChangeDeliveryVariables,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { instantToShopTime } from "@/lib/utils/shop-time";
import {
  addDeliveryIssues,
  findFee,
  listFeesFor,
  toDeliveryInput,
  type DeliveryDraft,
  type TravelFees,
} from "./delivery-draft";
import { FeeField } from "./fee-field";
import { toTravel } from "./priced-order";
import { VisitFields } from "./visit-fields";

export type DeliveryFormValues = Pick<
  ChangeDeliveryVariables,
  "delivery" | "pickupFeeId" | "customerPhone" | "isConfirmed"
>;

type DeliveryFormProps = FormFrameProps & {
  /** The ticket as it was when the form was opened. */
  ticket: Ticket;
  onSubmit: (values: DeliveryFormValues) => Promise<void>;
};

/**
 * What it can cost. The fee that the order has stays possible after the owner
 * changed the list. Once it was paid, only what keeps the total.
 */
function listFees(
  { fee, payment }: Ticket,
  offered: DeliveryFee[],
): DeliveryFee[] {
  const fees =
    fee && !offered.some(({ id }) => id === fee.id)
      ? [fee, ...offered]
      : offered;

  return payment
    ? fees.filter(({ amountIdr }) => amountIdr === (fee?.amountIdr ?? 0))
    : fees;
}

/** Fetching it was work too, so that keeps a fee when the customer collects it. */
const toTravelFees = (ticket: Ticket, rates: TravelFees): TravelFees => ({
  deliveryFees:
    rates.deliveryFees || ticket.delivery
      ? listFees(ticket, rates.deliveryFees ?? [])
      : null,
  pickupFees:
    ticket.pickup && !ticket.payment ? listFees(ticket, rates.pickupFees) : [],
});

/** Changes where the laundry goes. Loads what that can cost first. */
export function DeliveryForm({ ticket, ...props }: DeliveryFormProps) {
  const ratesQuery = useQuery(currentRatesQueryOptions());
  const rates = ratesQuery.data?.data;

  if (!rates) {
    return ratesQuery.isError ? (
      <LoadFailure
        title={t("Couldn't load the delivery fees")}
        error={ratesQuery.error}
        isRetrying={ratesQuery.isFetching}
        onRetry={() => void ratesQuery.refetch()}
      />
    ) : (
      <Loading>{t("Loading the delivery fees…")}</Loading>
    );
  }

  const fees = toTravelFees(ticket, rates);

  if (!fees.deliveryFees?.length) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p>
          {ticket.payment && fees.deliveryFees
            ? t(
                "This order is paid, so its total can't change any more. The shop has no free delivery, so the customer collects it.",
              )
            : t("The shop doesn't offer home delivery any more.")}
        </p>
        <Button autoFocus variant="outline" onClick={props.onCancel}>
          {t("Go back")}
        </Button>
      </div>
    );
  }

  return <ChangeForm ticket={ticket} fees={fees} {...props} />;
}

type ChangeInput = {
  delivery: DeliveryDraft;
  /** Only asked for if the ticket has none. */
  customerPhone: string;
  /** Staff made sure that the address comes from the customer. */
  isConfirmed: boolean;
};

const toInput = ({ delivery, fee, timeZone }: Ticket): ChangeInput => ({
  delivery: {
    how: "deliver",
    address: delivery?.address ?? "",
    note: delivery?.note ?? "",
    at: delivery ? instantToShopTime(delivery.deliverAt, timeZone) : "",
    feeId: fee?.id ?? "",
  },
  customerPhone: "",
  isConfirmed: false,
});

/** As the backend saves it. */
const toOneLine = (text: string) => text.trim().replace(/\s+/g, " ");

const isNewAddress = ({ how, address }: DeliveryDraft, ticket: Ticket) =>
  how === "deliver" && toOneLine(address) !== ticket.delivery?.address;

function createSchema(ticket: Ticket, fees: TravelFees) {
  return z
    .object({
      delivery: z.object({
        how: z.enum(["collect", "deliver"]),
        address: z.string(),
        note: z.string(),
        at: z.string(),
        feeId: z.string(),
      }),
      customerPhone: z.string().trim(),
      isConfirmed: z.boolean(),
    })
    .superRefine(({ delivery, customerPhone, isConfirmed }, context) => {
      addDeliveryIssues(context, delivery, {
        fees,
        timeZone: ticket.timeZone,
        finishedAt: ticket.readyAt ? null : new Date(ticket.promisedAt),
        current: ticket.delivery ? toInput(ticket).delivery.at : undefined,
      });

      if (delivery.how === "collect") {
        return;
      }

      if (!ticket.customerPhone && !customerPhone) {
        context.addIssue({
          code: "custom",
          path: ["customerPhone"],
          message: textKey("Enter a phone number for the delivery"),
        });
      }

      if (isNewAddress(delivery, ticket) && !isConfirmed) {
        context.addIssue({
          code: "custom",
          path: ["isConfirmed"],
          message: textKey("Do this first, then tick the box"),
        });
      }
    });
}

function toValues(
  { delivery: draft, customerPhone, isConfirmed }: ChangeInput,
  ticket: Ticket,
  fees: TravelFees,
): DeliveryFormValues {
  const delivery = toDeliveryInput(draft, fees, ticket.timeZone);

  if (!delivery) {
    const pickupFeeId = findFee(draft, fees)?.id;

    return pickupFeeId && pickupFeeId !== ticket.fee?.id
      ? { delivery: null, pickupFeeId }
      : { delivery: null };
  }

  // A time that was left alone keeps its exact value.
  const deliverAt =
    ticket.delivery && draft.at === toInput(ticket).delivery.at
      ? ticket.delivery.deliverAt
      : delivery.deliverAt;

  return {
    delivery: { ...delivery, deliverAt },
    customerPhone: ticket.customerPhone
      ? undefined
      : customerPhone.trim() || undefined,
    isConfirmed: isNewAddress(draft, ticket) ? isConfirmed : undefined,
  };
}

const isUnchanged = (
  { delivery }: DeliveryFormValues,
  { delivery: before, fee }: Ticket,
): boolean =>
  delivery === null
    ? before === null
    : toOneLine(delivery.address) === before?.address &&
      (delivery.note ? toOneLine(delivery.note) : null) === before.note &&
      delivery.deliverAt === before.deliverAt &&
      delivery.feeId === fee?.id;

function ChangeForm({
  ticket,
  fees,
  onSubmit,
  ...frame
}: DeliveryFormProps & { fees: TravelFees }) {
  const [hasSentNothing, setHasSentNothing] = useState(false);
  const { reference, customerPhone, timeZone, payment, readyAt } = ticket;

  const form = useAppForm({
    defaultValues: toInput(ticket),
    validators: { onSubmit: createSchema(ticket, fees) },
    listeners: { onChange: () => setHasSentNothing(false) },
    onSubmit: async ({ value }) => {
      const values = toValues(value, ticket, fees);

      if (isUnchanged(values, ticket)) {
        setHasSentNothing(true);
      } else {
        await onSubmit(values);
      }
    },
  });

  return (
    <FormFrame
      title={
        ticket.delivery
          ? t("Change the delivery")
          : t("Bring it to the customer")
      }
      submitLabel={t("Save the change")}
      cancelLabel={t("Go back")}
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <FieldGroup>
        {ticket.delivery ? (
          <form.Field name="delivery.how">
            {(field) => (
              <Choice
                name="change-how"
                legend={t("How does the customer get it back?")}
                startsFocused
                value={field.state.value}
                options={[
                  { value: "deliver", label: t("Home delivery") },
                  { value: "collect", label: t("Collects at the shop") },
                ]}
                errors={field.state.meta.errors}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
        ) : null}
        <form.Subscribe selector={({ values }) => values.delivery}>
          {(draft) => (
            <>
              {draft.how === "deliver" ? (
                <VisitFields
                  form={form}
                  fields="delivery"
                  idPrefix="change"
                  timeLegend={t("Planned delivery")}
                  timeZone={timeZone}
                  finishedAt={readyAt ? null : new Date(ticket.promisedAt)}
                  current={
                    ticket.delivery ? toInput(ticket).delivery.at : undefined
                  }
                />
              ) : null}
              <form.Field name="delivery.feeId">
                {(field) => (
                  <FeeField
                    id="change-fee"
                    travel={toTravel(
                      ticket.pickup !== null,
                      draft.how === "deliver",
                    )}
                    fees={listFeesFor(draft, fees)}
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onChange={field.handleChange}
                  />
                )}
              </form.Field>
              {draft.how === "deliver" && !customerPhone ? (
                <form.Field name="customerPhone">
                  {(field) => (
                    <TextField
                      id="change-phone"
                      type="tel"
                      label={t("Phone number")}
                      hint={t("The courier calls it.")}
                      value={field.state.value}
                      errors={field.state.meta.errors}
                      onBlur={field.handleBlur}
                      onChange={field.handleChange}
                    />
                  )}
                </form.Field>
              ) : null}
              {isNewAddress(draft, ticket) ? (
                <form.Field name="isConfirmed">
                  {(field) => (
                    <Field orientation="horizontal">
                      <Checkbox
                        id="change-confirmed"
                        checked={field.state.value}
                        aria-invalid={field.state.meta.errors.length > 0}
                        aria-describedby="change-confirmed-error"
                        onBlur={field.handleBlur}
                        onCheckedChange={field.handleChange}
                      />
                      <FieldContent>
                        <FieldLabel htmlFor="change-confirmed">
                          {customerPhone
                            ? t(
                                "I called {phone}, and the customer gave this address",
                                { phone: customerPhone },
                              )
                            : t(
                                "The customer is here and showed the ticket {reference}",
                                { reference },
                              )}
                        </FieldLabel>
                        <FieldError
                          id="change-confirmed-error"
                          errors={field.state.meta.errors}
                        />
                      </FieldContent>
                    </Field>
                  )}
                </form.Field>
              ) : null}
              <NewTotal ticket={ticket} fee={findFee(draft, fees)} />
            </>
          )}
        </form.Subscribe>
        {payment ? (
          <p className="text-muted-foreground">
            {t("This order is paid, so its total stays the same.")}
          </p>
        ) : null}
        {hasSentNothing ? (
          <FieldError>
            {t("Nothing is different yet. Change at least one value.")}
          </FieldError>
        ) : null}
      </FieldGroup>
    </FormFrame>
  );
}

/** What the customer pays after this change. */
function NewTotal({
  ticket: { totalIdr, fee: before, payment },
  fee,
}: {
  ticket: Ticket;
  fee: DeliveryFee | null;
}) {
  const newTotalIdr = payment
    ? totalIdr
    : totalIdr - (before?.amountIdr ?? 0) + (fee?.amountIdr ?? 0);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 border-t pt-5">
      <span className="text-lg font-semibold">
        {payment ? t("Total") : t("New total")}
      </span>
      <span className="flex flex-wrap items-center gap-x-4">
        {newTotalIdr === totalIdr ? null : (
          <del className="text-lg text-muted-foreground tabular-nums">
            <span className="sr-only">{t("Was")} </span>
            {formatRupiah(totalIdr)}
          </del>
        )}
        <output className="text-2xl font-bold tabular-nums">
          {formatRupiah(newTotalIdr)}
        </output>
      </span>
    </div>
  );
}
