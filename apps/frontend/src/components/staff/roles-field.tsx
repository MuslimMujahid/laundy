import { useLayoutEffect, useRef } from "react";
import { describedBy, type FieldProps } from "@/components/forms/field-props";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { t } from "@/lib/i18n";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";
import { ROLE_HINTS, ROLE_LABELS, STAFF_ROLES } from "./staff-roles";

type RolesFieldProps = {
  id: string;
  value: StaffRole[];
  errors: FieldProps["errors"];
  /** Whether to start here. The checkboxes ignore a plain `autoFocus`. */
  startsFocused?: boolean;
  onChange: (roles: StaffRole[]) => void;
};

/** What someone does at the shop. One person can do several things. */
export function RolesField({
  id,
  value,
  errors,
  startsFocused = false,
  onChange,
}: RolesFieldProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const hasError = errors.length > 0;

  useLayoutEffect(() => {
    if (startsFocused) {
      groupRef.current?.querySelector<HTMLElement>("[role=checkbox]")?.focus();
    }
  }, [startsFocused]);

  return (
    <FieldSet>
      <FieldLegend variant="label">{t("What do they do?")}</FieldLegend>
      <div ref={groupRef} className="flex flex-col gap-3">
        {STAFF_ROLES.map((role) => (
          <Field key={role} orientation="horizontal">
            <Checkbox
              id={`${id}-${role}`}
              checked={value.includes(role)}
              aria-invalid={hasError}
              aria-describedby={describedBy(
                `${id}-${role}-hint`,
                hasError && `${id}-error`,
              )}
              onCheckedChange={(isChecked) =>
                // Always in the same order, whatever was pressed first.
                onChange(
                  STAFF_ROLES.filter((other) =>
                    other === role ? isChecked : value.includes(other),
                  ),
                )
              }
            />
            <FieldContent>
              <FieldLabel htmlFor={`${id}-${role}`}>
                {ROLE_LABELS[role]()}
              </FieldLabel>
              <FieldDescription id={`${id}-${role}-hint`}>
                {ROLE_HINTS[role]()}
              </FieldDescription>
            </FieldContent>
          </Field>
        ))}
      </div>
      <FieldError id={`${id}-error`} errors={errors} />
    </FieldSet>
  );
}
