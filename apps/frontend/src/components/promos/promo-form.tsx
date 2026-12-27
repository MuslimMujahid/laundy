import { useQuery } from "@tanstack/react-query";
import { Choice } from "@/components/forms/choice";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { TextField } from "@/components/forms/text-field";
import { FieldGroup } from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { useNow } from "@/lib/hooks/use-now";
import { t } from "@/lib/i18n";
import { priceListQueryOptions } from "@/lib/services/api/shop/shop.queries";
import { formatNumber } from "@/lib/utils/pricing";
import { shopDateFromNow } from "@/lib/utils/shop-time";
import {
  createPromoSchema,
  EMPTY_PROMO,
  toPromoValues,
  type PromoInput,
  type PromoValues,
} from "./promo-schema";
import { ServicesField } from "./services-field";

const listKinds = () =>
  [
    { value: "percent", label: t("A percentage") },
    { value: "amount", label: t("An amount in rupiah") },
  ] satisfies { value: PromoInput["kind"]; label: string }[];

const listScopes = () =>
  [
    { value: "order", label: t("The whole order") },
    { value: "services", label: t("Only some services") },
  ] satisfies { value: PromoInput["scope"]; label: string }[];

type PromoFormProps = FormFrameProps & {
  timeZone: string;
  onSubmit: (values: PromoValues) => Promise<void>;
};

/** Creates a promo. It can't be changed afterwards, only ended. */
export function PromoForm({ timeZone, onSubmit, ...frame }: PromoFormProps) {
  const { data: prices } = useQuery(priceListQueryOptions());
  const today = shopDateFromNow(0, timeZone, useNow().wall);

  const form = useAppForm({
    defaultValues: EMPTY_PROMO,
    validators: { onSubmit: createPromoSchema(today) },
    onSubmit: ({ value }) => onSubmit(toPromoValues(value)),
  });

  // Typing in a field clears that field's error, but not that of another one
  // that it puts right. Left in place, it would block every later save.
  function clearErrors() {
    for (const name of Object.keys(form.state.fieldMeta)) {
      form.setFieldMeta(name as keyof PromoInput, (meta) => ({
        ...meta,
        errorMap: { ...meta.errorMap, onSubmit: undefined },
      }));
    }
  }

  return (
    <FormFrame
      title={t("New promo")}
      description={t(
        "Staff can give it when they take in an order. It can't be changed later, so to change it, end it and make another one.",
      )}
      submitLabel={t("Create the promo")}
      onSubmit={() => {
        clearErrors();
        void form.handleSubmit();
      }}
      {...frame}
    >
      <FieldGroup className="sm:max-w-140">
        <form.Field name="name">
          {(field) => (
            <TextField
              id="promo-name"
              label={t("Name")}
              hint={t("Staff and customers see it, such as Promo Januari.")}
              autoFocus
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>

        <form.Field
          name="kind"
          listeners={{ onChange: () => form.setFieldValue("value", "") }}
        >
          {(field) => (
            <Choice
              name="promo-kind"
              legend={t("What does it take off?")}
              value={field.state.value}
              options={listKinds()}
              errors={field.state.meta.errors}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
        <form.Subscribe selector={({ values }) => values.kind}>
          {(kind) =>
            kind ? (
              <form.Field name="value">
                {(field) => (
                  <TextField
                    id="promo-value"
                    label={
                      kind === "percent"
                        ? t("Percentage")
                        : t("Amount in rupiah, once for each order")
                    }
                    hint={t("Such as {example}.", {
                      example: kind === "percent" ? 10 : formatNumber(5000),
                    })}
                    inputMode="numeric"
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onBlur={field.handleBlur}
                    onChange={field.handleChange}
                  />
                )}
              </form.Field>
            ) : null
          }
        </form.Subscribe>

        <form.Field name="scope">
          {(field) => (
            <Choice
              name="promo-scope"
              legend={t("What is it for?")}
              value={field.state.value}
              options={listScopes()}
              errors={field.state.meta.errors}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
        <form.Subscribe selector={({ values }) => values.scope}>
          {(scope) =>
            scope === "services" ? (
              <form.Field name="serviceIds">
                {(field) => (
                  <ServicesField
                    id="promo-services"
                    services={prices?.data.services ?? []}
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onChange={field.handleChange}
                  />
                )}
              </form.Field>
            ) : null
          }
        </form.Subscribe>

        <form.Field name="minimum">
          {(field) => (
            <TextField
              id="promo-minimum"
              label={t("Lowest amount in rupiah (optional)")}
              hint={t(
                "What the services that it is for must cost together, before the discount.",
              )}
              inputMode="numeric"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>

        <div className="flex flex-col gap-6 @sm/field-group:flex-row @sm/field-group:gap-5">
          <form.Field name="firstDay">
            {(field) => (
              <TextField
                id="promo-first-day"
                type="date"
                label={t("First day (optional)")}
                hint={t("Without one, it starts now.")}
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
          <form.Field name="lastDay">
            {(field) => (
              <TextField
                id="promo-last-day"
                type="date"
                label={t("Last day (optional)")}
                hint={t("Without one, it goes on until you end it.")}
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
        </div>
      </FieldGroup>
    </FormFrame>
  );
}
