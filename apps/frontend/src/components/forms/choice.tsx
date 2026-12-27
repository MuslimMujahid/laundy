import { useLayoutEffect, useRef } from "react";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { describedBy, type FieldProps } from "./field-props";

type ChoiceProps<Value extends string> = {
  name: string;
  legend: string;
  /** By default like the label of any other field. */
  legendVariant?: "legend" | "label";
  hint?: string;
  value: Value | null;
  options: { value: Value; label: string }[];
  errors: FieldProps["errors"];
  /** Whether to start here. The radio buttons ignore a plain `autoFocus`. */
  startsFocused?: boolean;
  /** A disabled fieldset doesn't lock the radio buttons, so say it here too. */
  disabled?: boolean;
  onChange: (value: Value) => void;
};

/** One of a few answers, none of them chosen in advance. */
export function Choice<Value extends string>({
  name,
  legend,
  legendVariant = "label",
  hint,
  value,
  options,
  errors,
  startsFocused = false,
  disabled = false,
  onChange,
}: ChoiceProps<Value>) {
  const groupRef = useRef<HTMLDivElement>(null);
  const hasError = errors.length > 0;

  useLayoutEffect(() => {
    if (startsFocused) {
      groupRef.current?.querySelector<HTMLElement>("[role=radio]")?.focus();
    }
  }, [startsFocused]);

  return (
    <FieldSet>
      <FieldLegend id={`${name}-legend`} variant={legendVariant}>
        {legend}
      </FieldLegend>
      {hint ? (
        <FieldDescription id={`${name}-hint`}>{hint}</FieldDescription>
      ) : null}
      <RadioGroup
        ref={groupRef}
        aria-labelledby={`${name}-legend`}
        aria-describedby={describedBy(
          Boolean(hint) && `${name}-hint`,
          hasError && `${name}-error`,
        )}
        aria-invalid={hasError}
        disabled={disabled}
        value={value}
        onValueChange={(chosen) => onChange(chosen as Value)}
      >
        {options.map((option) => (
          <Field key={option.value} orientation="horizontal">
            <RadioGroupItem
              id={`${name}-${option.value}`}
              value={option.value}
            />
            <FieldLabel htmlFor={`${name}-${option.value}`}>
              {option.label}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
      <FieldError id={`${name}-error`} errors={errors} />
    </FieldSet>
  );
}
