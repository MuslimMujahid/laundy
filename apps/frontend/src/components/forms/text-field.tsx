import type { ReactNode } from "react";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { describedBy, type FieldProps } from "./field-props";

type TextFieldProps = FieldProps & {
  label: string;
  hint?: ReactNode;
  type?: "text" | "tel" | "email" | "password" | "date";
  inputMode?: "numeric";
  /** What the browser may fill in. By default nothing, on a shared computer. */
  autoComplete?: "off" | "new-password" | "current-password" | "one-time-code";
  autoFocus?: boolean;
  readOnly?: boolean;
  /** For an error that is shown elsewhere, because other fields share it. */
  isInvalid?: boolean;
  errorId?: string;
};

/** One line of text with its label, hint and errors. */
export function TextField({
  id,
  label,
  hint,
  type = "text",
  inputMode,
  autoComplete = "off",
  value,
  errors,
  autoFocus,
  readOnly,
  isInvalid = false,
  errorId: sharedErrorId,
  onBlur,
  onChange,
}: TextFieldProps) {
  const hasError = errors.length > 0;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <Field data-invalid={hasError}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        readOnly={readOnly}
        value={value}
        aria-invalid={hasError || isInvalid}
        aria-describedby={describedBy(
          hint !== undefined && hintId,
          hasError && errorId,
          isInvalid && sharedErrorId !== undefined && sharedErrorId,
        )}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint === undefined ? null : (
        <FieldDescription id={hintId}>{hint}</FieldDescription>
      )}
      <FieldError id={errorId} errors={errors} />
    </Field>
  );
}
