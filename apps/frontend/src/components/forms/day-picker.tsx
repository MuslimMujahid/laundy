import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import { t } from "@/lib/i18n";
import { getMonday, toDays, toMonths, toWeekdays } from "./calendar-days";

const SHOWN_DAYS = 14;

type DayPickerProps = {
  /** Such as "2026-12-28", or empty if no day is chosen. */
  value: string;
  /** The first day that can be chosen. */
  firstDay: string;
  isInvalid: boolean;
  /** ID of the error, if there is one. */
  errorId: string | undefined;
  onChange: (day: string) => void;
};

/** Two weeks of days, with the weeks starting on Monday. */
export function DayPicker({
  value,
  firstDay,
  isInvalid,
  errorId,
  onChange,
}: DayPickerProps) {
  const [start, setStart] = useState(() => getFirstShown(value, firstDay));

  const days = toDays(start, SHOWN_DAYS);

  const move = (count: number) => {
    const [day] = toDays(start, 1, count);

    if (day) {
      setStart(day.date);
    }
  };

  return (
    <div className="w-full @sm/field-group:w-77">
      <div className="flex items-center justify-between @lg/field-group:-mx-4">
        <Button
          variant="link"
          size="inline"
          className="size-11"
          aria-label={t("Two weeks earlier")}
          disabled={start <= firstDay}
          focusableWhenDisabled
          onClick={() => move(-SHOWN_DAYS)}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <p
          aria-live="polite"
          className="text-center text-[0.9375rem] leading-5 font-semibold @lg/field-group:whitespace-nowrap"
        >
          {toMonths(days)}
        </p>
        <Button
          variant="link"
          size="inline"
          className="size-11"
          aria-label={t("Two weeks later")}
          onClick={() => move(SHOWN_DAYS)}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
      <div
        aria-hidden="true"
        className="grid h-10 grid-cols-7 items-center text-center text-muted-foreground"
      >
        {toWeekdays().map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>
      <RadioGroup
        // Which day can be reached with Tab depends on the days shown.
        key={start}
        aria-label={t("Day")}
        aria-invalid={isInvalid}
        aria-describedby={errorId}
        className="grid-cols-7 gap-x-0 gap-y-1"
        value={value}
        onValueChange={(day) => onChange(day as string)}
      >
        {days.map(({ date, dayOfMonth, name }) => (
          <RadioPrimitive.Root
            key={date}
            value={date}
            disabled={date < firstDay}
            aria-label={name}
            className="flex h-11 w-full cursor-pointer items-center justify-center rounded-full hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring data-checked:bg-primary data-checked:font-bold data-checked:text-primary-foreground data-disabled:pointer-events-none data-disabled:text-input"
          >
            {dayOfMonth}
          </RadioPrimitive.Root>
        ))}
      </RadioGroup>
    </div>
  );
}

/** Starts this week, unless the chosen day is further away than that shows. */
function getFirstShown(value: string, firstDay: string): string {
  const thisWeek = getMonday(firstDay);
  const last = toDays(thisWeek, SHOWN_DAYS).at(-1)?.date ?? firstDay;

  return value > last ? getMonday(value) : thisWeek;
}
