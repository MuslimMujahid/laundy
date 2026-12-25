import { describedBy, type FieldProps } from "@/components/forms/field-props";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ServiceUnit } from "@/lib/services/api/shop/shop.api";
import { formatRupiah } from "@/lib/utils/pricing";

type QuantityFieldProps = FieldProps & {
  label: string;
  unit: ServiceUnit;
  /** What one unit costs. */
  rateIdr: number;
};

/** How much of one service was ordered. */
export function QuantityField({
  id,
  label,
  unit,
  rateIdr,
  value,
  errors,
  onBlur,
  onChange,
}: QuantityFieldProps) {
  const hasError = errors.length > 0;
  const rateId = `${id}-rate`;
  const errorId = `${id}-error`;

  return (
    <Field data-invalid={hasError}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor={id}>
            {label} ({unit === "kg" ? "kg" : "pieces"})
          </FieldLabel>
          <FieldDescription id={rateId}>
            {formatRupiah(rateIdr)}/{unit}
          </FieldDescription>
        </div>
        <Input
          id={id}
          className="w-28 text-right"
          inputMode={unit === "kg" ? "decimal" : "numeric"}
          autoComplete="off"
          value={value}
          aria-invalid={hasError}
          aria-describedby={describedBy(rateId, hasError && errorId)}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
      <FieldError id={errorId} errors={errors} />
    </Field>
  );
}
