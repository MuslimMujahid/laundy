import { z } from "zod";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { t, textKey, type PlainText } from "@/lib/i18n";

/** Free text that explains a change, such as why it was made. */
export const reasonSchema = (missing: PlainText) =>
  z
    .string()
    .trim()
    .min(1, missing)
    .max(200, textKey("Use at most 200 characters"));

type ReasonFieldProps = {
  id: string;
  label: string;
  hint?: string;
  value: string;
  errors: ({ message?: string } | undefined)[];
  autoFocus?: boolean;
  onBlur: () => void;
  onChange: (value: string) => void;
};

export function ReasonField({
  id,
  label,
  hint = t(
    "Everyone who opens this ticket can read this. Leave out customer details.",
  ),
  value,
  errors,
  autoFocus,
  onBlur,
  onChange,
}: ReasonFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const hasError = errors.length > 0;

  return (
    <Field data-invalid={hasError}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        autoFocus={autoFocus}
        data-next-focus
        autoComplete="off"
        value={value}
        aria-invalid={hasError}
        aria-describedby={hasError ? `${hintId} ${errorId}` : hintId}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldDescription id={hintId}>{hint}</FieldDescription>
      <FieldError id={errorId} errors={errors} />
    </Field>
  );
}
