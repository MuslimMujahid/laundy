import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { useState } from "react";
import { RADIO_BUTTON } from "@/components/forms/button-choice";
import { DayPicker } from "@/components/forms/day-picker";
import { describedBy, type FieldProps } from "@/components/forms/field-props";
import { TextField } from "@/components/forms/text-field";
import {
  FieldDescription,
  FieldError,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup } from "@/components/ui/radio-group";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils/cn";
import { useNow } from "@/lib/hooks/use-now";
import {
  formatShopClock,
  formatShopDate,
  getZonePlace,
  shopDateFromNow,
  shopTimeToInstant,
  toClockText,
} from "@/lib/utils/shop-time";
import {
  describeUsualTime,
  parseClockTime,
  type UsualTime,
} from "./usual-times";

const OTHER = "other";

type TimeFieldProps = FieldProps & {
  legend: string;
  legendVariant?: "legend" | "label";
  timeZone: string;
  /** What staff can choose with one press, besides any other time. */
  usualTimes: UsualTime[];
  /** The first day that can be chosen. Without it, that is today. */
  firstDay?: string;
  /** The time that a ticket already has. It may stay, even if it has passed. */
  current?: string;
};

/**
 * One of the usual times, or any other. The value is on the shop's clock, such
 * as "2026-12-27T17:00".
 */
export function TimeField({
  id,
  value,
  errors,
  legend,
  legendVariant,
  timeZone,
  usualTimes,
  firstDay,
  current,
  onBlur,
  onChange,
}: TimeFieldProps) {
  const now = useNow().wall;
  const [isOther, setIsOther] = useState(false);

  const options =
    current === undefined
      ? usualTimes
      : [
          {
            value: current,
            label: t("Keep {time}", {
              time: describeUsualTime(current, timeZone, now, {
                inSentence: true,
              }),
            }),
          },
          ...usualTimes.filter((time) => time.value !== current).slice(0, 2),
        ];

  // A chosen time stays, even once it is no longer one of the usual times.
  if (value && !isOther && !options.some((option) => option.value === value)) {
    options.unshift({
      value,
      label: describeUsualTime(value, timeZone, now),
    });
  }

  const hasError = errors.length > 0;
  const errorId = `${id}-error`;
  const dateId = `${id}-date`;
  const instant = shopTimeToInstant(value, timeZone);
  const place = getZonePlace(timeZone);

  return (
    <FieldSet className="gap-3">
      <FieldLegend id={`${id}-legend`} variant={legendVariant}>
        {legend}
      </FieldLegend>
      <RadioGroup
        aria-labelledby={`${id}-legend`}
        aria-invalid={hasError}
        aria-describedby={describedBy(
          instant !== null && dateId,
          hasError && errorId,
        )}
        className="grid-cols-2 @lg/field-group:flex @lg/field-group:flex-wrap"
        value={isOther ? OTHER : value || null}
        onValueChange={(chosen) => {
          setIsOther(chosen === OTHER);

          if (chosen !== OTHER) {
            onChange(chosen as string);
          }
        }}
        onBlur={onBlur}
      >
        {[...options, { value: OTHER, label: t("Other time") }].map(
          (option) => (
            <RadioPrimitive.Root
              key={option.value}
              value={option.value}
              className={cn(
                RADIO_BUTTON,
                "min-h-11 px-4 py-1.5 text-center leading-tight whitespace-normal",
                // Fills the row that it would otherwise be alone in.
                option.value === OTHER &&
                  options.length % 2 === 0 &&
                  "col-span-2",
              )}
            >
              {option.label}
            </RadioPrimitive.Root>
          ),
        )}
      </RadioGroup>
      {instant ? (
        <FieldDescription id={dateId} className="text-base">
          {t("{date}, {time} ({place} time)", {
            date: formatShopDate(instant.getTime(), timeZone, {
              withYear: true,
            }),
            time: formatShopClock(instant.getTime(), timeZone),
            place,
          })}
        </FieldDescription>
      ) : null}
      {isOther ? (
        <OtherTime
          id={id}
          value={value}
          firstDay={firstDay ?? shopDateFromNow(0, timeZone, now)}
          place={place}
          errorId={hasError ? errorId : undefined}
          onBlur={onBlur}
          onChange={onChange}
        />
      ) : null}
      <FieldError id={errorId} errors={errors} />
    </FieldSet>
  );
}

type OtherTimeProps = Omit<FieldProps, "errors"> & {
  firstDay: string;
  place: string;
  errorId: string | undefined;
};

function OtherTime({
  id,
  value,
  firstDay,
  place,
  errorId,
  onBlur,
  onChange,
}: OtherTimeProps) {
  const [day = "", time = ""] = value.split("T");
  const [timeText, setTimeText] = useState(toClockText(time));

  const update = (newDay: string, newTimeText: string) =>
    onChange(`${newDay}T${parseClockTime(newTimeText) ?? ""}`);

  return (
    <div className="flex flex-col gap-4 rounded-lg border-[1.5px] border-input p-3 @sm/field-group:self-start @lg/field-group:flex-row @lg/field-group:gap-6 @lg/field-group:px-5 @lg/field-group:py-4">
      <DayPicker
        value={day}
        firstDay={firstDay}
        isInvalid={errorId !== undefined}
        errorId={errorId}
        onChange={(newDay) => update(newDay, timeText)}
      />
      <div className="@lg/field-group:w-56 @lg/field-group:border-l @lg/field-group:pt-2 @lg/field-group:pl-6">
        <TextField
          id={`${id}-time`}
          label={t("Time")}
          hint={t("Shop time ({place}), such as 14:30", { place })}
          value={timeText}
          isInvalid={errorId !== undefined && !parseClockTime(timeText)}
          errorId={errorId}
          errors={[]}
          onBlur={() => {
            setTimeText((text) => toClockText(parseClockTime(text) ?? text));
            onBlur();
          }}
          onChange={(text) => {
            setTimeText(text);
            update(day, text);
          }}
        />
      </div>
    </div>
  );
}
