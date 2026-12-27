import { useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";
import type { DayRange } from "@/lib/utils/day-range";
import { countDays, MAX_DAYS } from "./report-period";

const day = z.iso.date(textKey("Choose a day"));

const datesSchema = z
  .object({ from: day, to: day })
  .refine((range) => countDays(range) >= 1, {
    path: ["to"],
    message: textKey("This is before the first day"),
  })
  .refine((range) => countDays(range) <= MAX_DAYS, {
    path: ["to"],
    message: textKey("Choose at most a year"),
  });

/** Any days, both of them included. */
export function DatesForm({ range }: { range: DayRange }) {
  const navigate = useNavigate();

  const form = useAppForm({
    defaultValues: { from: range.from, to: range.to },
    validators: { onSubmit: datesSchema },
    onSubmit: ({ value }) =>
      navigate({ to: "/reports", search: { period: "custom", ...value } }),
  });

  return (
    <form
      noValidate
      aria-label={t("Dates")}
      className="grid items-start gap-4 sm:grid-cols-[12rem_12rem_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="from">
        {({ state, handleBlur, handleChange }) => (
          <TextField
            id="from"
            type="date"
            label={t("First day")}
            value={state.value}
            errors={state.meta.errors}
            onBlur={handleBlur}
            onChange={handleChange}
          />
        )}
      </form.Field>
      <form.Field name="to">
        {({ state, handleBlur, handleChange }) => (
          <TextField
            id="to"
            type="date"
            label={t("Last day")}
            value={state.value}
            errors={state.meta.errors}
            onBlur={handleBlur}
            onChange={handleChange}
          />
        )}
      </form.Field>
      <Button type="submit" className="sm:mt-8 sm:h-12">
        {t("Show these days")}
      </Button>
    </form>
  );
}
