import { describedBy, type FieldProps } from "@/components/forms/field-props";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { t } from "@/lib/i18n";
import type { ServiceRate } from "@/lib/services/api/shop/shop.api";

type ServicesFieldProps = {
  id: string;
  services: ServiceRate[];
  /** The IDs of the chosen ones. */
  value: string[];
  errors: FieldProps["errors"];
  onChange: (serviceIds: string[]) => void;
};

/** Which services a promo is for. */
export function ServicesField({
  id,
  services,
  value,
  errors,
  onChange,
}: ServicesFieldProps) {
  const hasError = errors.length > 0;
  const errorId = `${id}-error`;

  return (
    <FieldSet className="gap-3">
      <FieldLegend variant="label">{t("Which services?")}</FieldLegend>
      {services.map(({ serviceId, label }) => (
        <Field key={serviceId} orientation="horizontal">
          <Checkbox
            id={`${id}-${serviceId}`}
            checked={value.includes(serviceId)}
            aria-invalid={hasError}
            aria-describedby={describedBy(hasError && errorId)}
            onCheckedChange={(isChecked) =>
              onChange(
                isChecked
                  ? [...value, serviceId]
                  : value.filter((other) => other !== serviceId),
              )
            }
          />
          <FieldLabel htmlFor={`${id}-${serviceId}`}>{label}</FieldLabel>
        </Field>
      ))}
      <FieldError id={errorId} errors={errors} />
    </FieldSet>
  );
}
