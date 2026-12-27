import type { FieldProps } from "@/components/forms/field-props";
import { useNow } from "@/lib/hooks/use-now";
import { t } from "@/lib/i18n";
import { TimeField } from "./time-field";
import { getPromiseTimes } from "./usual-times";

type PromiseFieldProps = FieldProps & {
  timeZone: string;
  /** The promise a ticket already has. It may stay, even if it has passed. */
  current?: string;
  legendVariant?: "legend" | "label";
};

/** When the laundry will be ready. */
export function PromiseField({ timeZone, ...field }: PromiseFieldProps) {
  return (
    <TimeField
      legend={t("Promised for")}
      timeZone={timeZone}
      usualTimes={getPromiseTimes(timeZone, useNow().wall)}
      {...field}
    />
  );
}
