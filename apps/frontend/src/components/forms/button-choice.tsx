import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { useId, useLayoutEffect, useRef } from "react";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { RadioGroup } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils/cn";

/** For a radio button that looks like a button. */
export const RADIO_BUTTON =
  "flex cursor-pointer items-center justify-center rounded-full border-[1.5px] border-input bg-card font-semibold whitespace-nowrap select-none not-data-checked:hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-disabled:cursor-default";

type ButtonChoiceProps<Value extends string> = {
  legend: string;
  legendVariant?: "legend" | "label";
  options: readonly { value: Value; label: string }[];
  value: Value | null;
  isInvalid?: boolean;
  /** What explains why it is invalid. */
  errorId?: string;
  /** Whether to start here. The radio buttons ignore a plain `autoFocus`. */
  startsFocused?: boolean;
  isLocked?: boolean;
  onChange: (value: Value) => void;
};

/** One of two or three short answers, side by side. */
export function ButtonChoice<Value extends string>({
  legend,
  legendVariant = "label",
  options,
  value,
  isInvalid = false,
  errorId,
  startsFocused = false,
  isLocked = false,
  onChange,
}: ButtonChoiceProps<Value>) {
  const id = useId();
  const groupRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!startsFocused) {
      return;
    }

    const radios = groupRef.current;

    (
      radios?.querySelector<HTMLElement>("[role=radio][aria-checked=true]") ??
      radios?.querySelector<HTMLElement>("[role=radio]")
    )?.focus();
  }, [startsFocused]);

  return (
    <FieldSet>
      <FieldLegend id={id} variant={legendVariant}>
        {legend}
      </FieldLegend>
      <RadioGroup
        ref={groupRef}
        aria-labelledby={id}
        aria-invalid={isInvalid}
        aria-describedby={isInvalid ? errorId : undefined}
        className={options.length === 2 ? "grid-cols-2" : "grid-cols-3"}
        disabled={isLocked}
        value={value}
        onValueChange={(chosen) => onChange(chosen as Value)}
      >
        {options.map((option) => (
          <RadioPrimitive.Root
            key={option.value}
            value={option.value}
            className={cn(RADIO_BUTTON, "h-14 px-2 text-lg")}
          >
            {option.label}
          </RadioPrimitive.Root>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}
