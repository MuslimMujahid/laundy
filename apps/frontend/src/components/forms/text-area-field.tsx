import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils/cn";
import { describedBy, type FieldProps } from "./field-props";

type TextAreaFieldProps = FieldProps & {
  label: string;
  hint: string;
  /** How many lines it has room for before it grows. */
  size: "small" | "large";
};

/** Text of several lines with its label, hint and errors. */
export function TextAreaField({
  id,
  label,
  hint,
  size,
  value,
  errors,
  onBlur,
  onChange,
}: TextAreaFieldProps) {
  const hasError = errors.length > 0;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <Field data-invalid={hasError}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea
        id={id}
        autoComplete="off"
        className={cn(size === "small" ? "min-h-21" : "min-h-44")}
        value={value}
        aria-invalid={hasError}
        aria-describedby={describedBy(hintId, hasError && errorId)}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldDescription id={hintId}>{hint}</FieldDescription>
      <FieldError id={errorId} errors={errors} />
    </Field>
  );
}
