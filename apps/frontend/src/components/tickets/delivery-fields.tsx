import { Choice } from "@/components/forms/choice";
import { TextAreaField } from "@/components/forms/text-area-field";
import { TextField } from "@/components/forms/text-field";
import { withFieldGroup } from "@/lib/hooks/forms";
import { useNow } from "@/lib/hooks/use-now";
import { t } from "@/lib/i18n";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { instantToShopTime } from "@/lib/utils/shop-time";
import { NO_DELIVERY } from "./delivery-draft";
import { TimeField } from "./time-field";
import { getDeliveryTimes } from "./usual-times";

type DeliveryFieldsProps = {
  idPrefix: string;
  fees: DeliveryFee[];
  timeZone: string;
  /** When the laundry will be finished. Null if it is, or nobody knows. */
  finishedAt: Date | null;
  /** The time that it already has, on the shop's clock. */
  current?: string;
};

const defaultProps: DeliveryFieldsProps = {
  idPrefix: "",
  fees: [],
  timeZone: "",
  finishedAt: null,
};

/** Where an order goes, when, and what that costs. */
export const DeliveryFields = withFieldGroup({
  defaultValues: NO_DELIVERY,
  props: defaultProps,
  render: function DeliveryFieldsRender({
    group,
    idPrefix,
    fees,
    timeZone,
    finishedAt,
    current,
  }) {
    const now = useNow().wall;

    const firstDay =
      finishedAt && finishedAt.getTime() > now
        ? instantToShopTime(finishedAt.toISOString(), timeZone).slice(
            0,
            "2026-12-27".length,
          )
        : undefined;

    return (
      <>
        <group.Field name="address">
          {(field) => (
            <TextAreaField
              id={`${idPrefix}-address`}
              label={t("Address")}
              hint={t("As the courier needs it: street, number and area.")}
              size="small"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </group.Field>
        <group.Field name="note">
          {(field) => (
            <TextField
              id={`${idPrefix}-note`}
              label={t("How to find it (optional)")}
              hint={t(
                "Such as the colour of the gate. The courier reads this.",
              )}
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </group.Field>
        <group.Field name="deliverAt">
          {(field) => (
            <TimeField
              id={`${idPrefix}-time`}
              legend={t("Planned delivery")}
              legendVariant="label"
              timeZone={timeZone}
              usualTimes={getDeliveryTimes(
                timeZone,
                now,
                finishedAt?.getTime() ?? null,
              )}
              firstDay={firstDay}
              current={current}
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </group.Field>
        {fees.length > 1 ? (
          <group.Field name="feeId">
            {(field) => (
              <Choice
                name={`${idPrefix}-fee`}
                legend={t("Delivery fee")}
                value={field.state.value || null}
                options={fees.map(({ id, name, amountIdr }) => ({
                  value: id,
                  label: `${name}, ${formatRupiah(amountIdr)}`,
                }))}
                errors={field.state.meta.errors}
                onChange={field.handleChange}
              />
            )}
          </group.Field>
        ) : null}
      </>
    );
  },
});
