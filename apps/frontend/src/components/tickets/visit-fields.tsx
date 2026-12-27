import { TextAreaField } from "@/components/forms/text-area-field";
import { TextField } from "@/components/forms/text-field";
import { withFieldGroup } from "@/lib/hooks/forms";
import { useNow } from "@/lib/hooks/use-now";
import { t } from "@/lib/i18n";
import { instantToShopTime } from "@/lib/utils/shop-time";
import { NO_VISIT } from "./delivery-draft";
import { TimeField } from "./time-field";
import { getDeliveryTimes } from "./usual-times";

type VisitFieldsProps = {
  idPrefix: string;
  /** What the time is for, such as "Planned delivery". */
  timeLegend: string;
  timeZone: string;
  /** When the laundry will be finished. Null if it is, or nobody knows. */
  finishedAt: Date | null;
  /** The time that it already has, on the shop's clock. */
  current?: string;
};

const defaultProps: VisitFieldsProps = {
  idPrefix: "",
  timeLegend: "",
  timeZone: "",
  finishedAt: null,
};

/** Where the courier has to go, and when. */
export const VisitFields = withFieldGroup({
  defaultValues: NO_VISIT,
  props: defaultProps,
  render: function VisitFieldsRender({
    group,
    idPrefix,
    timeLegend,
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
        <group.Field name="at">
          {(field) => (
            <TimeField
              id={`${idPrefix}-time`}
              legend={timeLegend}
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
      </>
    );
  },
});
