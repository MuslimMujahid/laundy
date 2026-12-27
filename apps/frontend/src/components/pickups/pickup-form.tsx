import { useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { CustomerField } from "@/components/tickets/customer-field";
import {
  addVisitIssues,
  type VisitDraft,
} from "@/components/tickets/delivery-draft";
import { VisitFields } from "@/components/tickets/visit-fields";
import { FieldError, FieldGroup } from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { useNow } from "@/lib/hooks/use-now";
import type { PickupValues } from "@/lib/hooks/use-pickup-save";
import { t, textKey } from "@/lib/i18n";
import type { Customer } from "@/lib/services/api/customers/customers.api";
import type { Pickup } from "@/lib/services/api/pickups/pickups.api";
import { instantToShopTime, shopTimeToInstant } from "@/lib/utils/shop-time";

type PickupInput = {
  customerName: string;
  customerPhone: string;
  visit: VisitDraft;
};

const toInput = (pickup: Pickup | null, timeZone: string): PickupInput => ({
  customerName: pickup?.customerName ?? "",
  customerPhone: pickup?.customerPhone ?? "",
  visit: {
    address: pickup?.address ?? "",
    note: pickup?.note ?? "",
    at: pickup ? instantToShopTime(pickup.pickupAt, timeZone) : "",
  },
});

const createSchema = (timeZone: string, current: string | undefined) =>
  z
    .object({
      customerName: z
        .string()
        .trim()
        .min(1, textKey("Enter the customer's name")),
      customerPhone: z
        .string()
        .trim()
        .min(1, textKey("Enter a phone number for the pickup")),
      visit: z.object({
        address: z.string(),
        note: z.string(),
        at: z.string(),
      }),
    })
    .superRefine(({ visit }, context) =>
      addVisitIssues(context, visit, {
        path: "visit",
        timeZone,
        finishedAt: null,
        current,
      }),
    );

function toValues(
  { customerName, customerPhone, visit }: PickupInput,
  pickup: Pickup | null,
  timeZone: string,
): PickupValues | null {
  // A time that was left alone keeps its exact value.
  const pickupAt =
    pickup && visit.at === toInput(pickup, timeZone).visit.at
      ? pickup.pickupAt
      : shopTimeToInstant(visit.at, timeZone)?.toISOString();

  return pickupAt === undefined
    ? null
    : {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        address: visit.address.trim(),
        note: visit.note.trim() || undefined,
        pickupAt,
      };
}

const isUnchanged = (values: PickupValues, pickup: Pickup): boolean =>
  values.customerName === pickup.customerName &&
  values.customerPhone === pickup.customerPhone &&
  values.address === pickup.address &&
  (values.note ?? null) === pickup.note &&
  values.pickupAt === pickup.pickupAt;

type PickupFormProps = FormFrameProps & {
  /** The request as it was when the form was opened, or null for a new one. */
  pickup: Pickup | null;
  membershipId: string;
  timeZone: string;
  /** What became of the last attempt. */
  outcome: ReactNode;
  onSubmit: (values: PickupValues) => Promise<void>;
};

/** Where to fetch laundry, and when. */
export function PickupForm({
  pickup,
  membershipId,
  timeZone,
  outcome,
  onSubmit,
  ...frame
}: PickupFormProps) {
  const now = useNow().wall;
  const [defaultValues] = useState(() => toInput(pickup, timeZone));
  const [hasSentNothing, setHasSentNothing] = useState(false);
  const current = pickup ? defaultValues.visit.at : undefined;
  // What came from a chosen customer or the request, rather than from staff.
  const filled = useRef(defaultValues);

  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: createSchema(timeZone, current) },
    listeners: { onChange: () => setHasSentNothing(false) },
    onSubmit: async ({ value }) => {
      const values = toValues(value, pickup, timeZone);

      if (values && pickup && isUnchanged(values, pickup)) {
        setHasSentNothing(true);
      } else if (values) {
        await onSubmit(values);
      }
    },
  });

  /** Keeps what staff typed themselves. */
  function fillIn({ name, phone, delivery }: Customer) {
    const { customerPhone, visit } = filled.current;

    form.setFieldValue("customerName", name);

    if (phone && form.getFieldValue("customerPhone") === customerPhone) {
      form.setFieldValue("customerPhone", phone);
      filled.current = { ...filled.current, customerPhone: phone };
    }

    if (form.getFieldValue("visit.address") === visit.address) {
      const address = delivery?.address ?? "";

      form.setFieldValue("visit.address", address);
      form.setFieldValue("visit.note", delivery?.note ?? "");

      filled.current = {
        ...filled.current,
        visit: { ...visit, address },
      };
    }
  }

  const customerSearch = { membershipId, timeZone, now, onChoose: fillIn };

  return (
    <FormFrame
      title={
        pickup
          ? t("Change {reference}", { reference: pickup.reference })
          : t("New request")
      }
      submitLabel={pickup ? t("Save the change") : t("Save the request")}
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <FieldGroup>
        <div className="flex flex-col gap-6 @lg/field-group:flex-row @lg/field-group:gap-5">
          <form.Field name="customerName">
            {(field) => (
              <CustomerField
                id="pickup-name"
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
                id="pickup-phone"
                label={t("Phone number")}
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
        <VisitFields
          form={form}
          fields="visit"
          idPrefix="pickup"
          timeLegend={t("Agreed time")}
          timeZone={timeZone}
          finishedAt={null}
          current={current}
        />
        {hasSentNothing ? (
          <FieldError>
            {t("Nothing is different yet. Change at least one value.")}
          </FieldError>
        ) : null}
        {outcome}
      </FieldGroup>
    </FormFrame>
  );
}
